import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import admin from "firebase-admin";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: false }));
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
app.use(cors({
  origin(origin, cb) {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    return cb(new Error("Origin not allowed"));
  },
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  maxAge: 86400
}));
app.use(express.json({ limit: "20mb", strict: true }));

const apiKey = process.env.GEMINI_API_KEY || "";
let firebaseReady = false;
try {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (raw) {
    const serviceAccount = JSON.parse(raw);
    if (serviceAccount.project_id) {
      admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
      firebaseReady = true;
    }
  }
} catch (error) {
  console.error("Firebase Admin configuration is invalid:", error.message);
}

async function requireUser(req, res, next) {
  if (!firebaseReady) return res.status(503).json({ error: { message: "خدمة المصادقة غير مهيأة على الخادم." } });
  const auth = req.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: { message: "يلزم تسجيل الدخول قبل استخدام الخدمة." } });
  try {
    req.user = await admin.auth().verifyIdToken(auth.slice(7), true);
    return next();
  } catch {
    return res.status(401).json({ error: { message: "جلسة الدخول غير صالحة. سجّل الدخول مجدداً." } });
  }
}

const limiter = rateLimit({
  windowMs: 60_000,
  limit: Number(process.env.RATE_LIMIT_PER_MINUTE || 20),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: req => req.user?.uid || req.ip,
  message: { error: { message: "تم تجاوز الحد المسموح مؤقتاً. حاول بعد دقيقة." } }
});

app.get("/health", (_req, res) => res.json({
  ok: true,
  service: "RBEED AI API",
  aiConfigured: Boolean(apiKey),
  authConfigured: firebaseReady
}));

const allowedModels = new Set([
  "gemini-3-flash-preview",
  "gemini-3.1-flash-image",
  "gemini-2.5-flash-image",
  "gemini-2.5-flash-preview-tts"
]);

// Frontend uses /v1beta/models/{model}:{action}; the colon is part of the path.
app.post(/^\/v1beta\/models\/([^:]+):(generateContent|streamGenerateContent)$/, requireUser, limiter, async (req, res) => {
  const model = req.params[0];
  const action = req.params[1];
  if (!allowedModels.has(model)) return res.status(404).json({ error: { message: "النموذج غير مسموح به." } });
  if (!apiKey) return res.status(503).json({ error: { message: "مفتاح الذكاء الاصطناعي غير مضبوط على الخادم." } });

  const upstreamUrl = new URL(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${action}`);
  if (action === "streamGenerateContent" && req.query.alt === "sse") upstreamUrl.searchParams.set("alt", "sse");
  try {
    const upstream = await fetch(upstreamUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout(Number(process.env.UPSTREAM_TIMEOUT_MS || 120000))
    });
    res.status(upstream.status);
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/json");
    res.setHeader("Cache-Control", "no-store");
    if (!upstream.body) return res.end();
    const reader = upstream.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done || res.destroyed) break;
      if (!res.write(Buffer.from(value))) await new Promise(resolve => res.once("drain", resolve));
    }
    return res.end();
  } catch (error) {
    if (!res.headersSent) return res.status(error.name === "TimeoutError" ? 504 : 502)
      .json({ error: { message: "تعذر الاتصال بخدمة الذكاء الاصطناعي." } });
    return res.end();
  }
});

app.use((err, _req, res, _next) => {
  if (err.message === "Origin not allowed") return res.status(403).json({ error: { message: "هذا النطاق غير مصرح له." } });
  console.error("Request error:", err.message);
  return res.status(400).json({ error: { message: "تعذر معالجة الطلب." } });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`RBEED AI backend listening on ${port}`));
