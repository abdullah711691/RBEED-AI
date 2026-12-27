import express from "express";
import cors from "cors";
import helmet from "helmet";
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
  allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json({ limit: "15mb" }));

const apiKey = process.env.GEMINI_API_KEY || "";
let firebaseReady = false;
try {
  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "{}");
  if (serviceAccount.project_id) {
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
    firebaseReady = true;
  }
} catch {
  console.error("Firebase Admin configuration is invalid.");
}

const perUserRate = new Map();
function rateLimit(req, res, next) {
  const now = Date.now();
  const state = perUserRate.get(req.user.uid) || { started: now, count: 0 };
  if (now - state.started >= 60_000) {
    state.started = now;
    state.count = 0;
  }
  state.count += 1;
  perUserRate.set(req.user.uid, state);
  if (state.count > 20) {
    return res.status(429).json({ error: { message: "Rate limit exceeded. Try again in one minute." } });
  }
  next();
}
async function requireUser(req, res, next) {
  if (!firebaseReady) return res.status(503).json({ error: { message: "Authentication is not configured on the server." } });
  const auth = req.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: { message: "Sign in is required." } });
  try {
    req.user = await admin.auth().verifyIdToken(auth.slice(7), true);
    return next();
  } catch {
    return res.status(401).json({ error: { message: "Invalid or expired sign-in token." } });
  }
}

app.get("/health", (_req, res) => res.json({
  status: "ok",
  aiConfigured: Boolean(apiKey),
  authConfigured: firebaseReady
}));

const allowedModels = new Set([
  "gemini-3-flash-preview",
  "gemini-3.1-flash-image",
  "gemini-2.5-flash-image",
  "gemini-2.5-flash-preview-tts"
]);

app.post("/v1beta/models/:model/:action", requireUser, rateLimit, async (req, res) => {
  if (!apiKey) return res.status(503).json({ error: { message: "Gemini API key is not configured." } });
  const { model, action } = req.params;
  if (!allowedModels.has(model) || !["generateContent", "streamGenerateContent"].includes(action)) {
    return res.status(400).json({ error: { message: "Unsupported model or action." } });
  }
  const upstreamUrl = new URL(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${action}`
  );
  if (action === "streamGenerateContent" && req.query.alt === "sse") {
    upstreamUrl.searchParams.set("alt", "sse");
  }
  try {
    const upstream = await fetch(upstreamUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout(120000)
    });
    res.status(upstream.status);
    const contentType = upstream.headers.get("content-type");
    if (contentType) res.setHeader("Content-Type", contentType);
    if (!upstream.body) return res.end();
    const reader = upstream.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.write(Buffer.from(value))) await new Promise(resolve => res.once("drain", resolve));
    }
    return res.end();
  } catch {
    if (!res.headersSent) return res.status(502).json({ error: { message: "AI provider connection failed." } });
    return res.end();
  }
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`RBEED AI backend listening on ${port}`));