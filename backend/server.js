import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { createRemoteJWKSet, jwtVerify } from "jose";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({
  origin(origin, cb) {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) return cb(null, true);
    return cb(new Error("Origin not allowed"));
  },
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  maxAge: 86400
}));
app.use(express.json({ limit: "20mb", strict: true }));

const apiKey = process.env.GEMINI_API_KEY || "";
const firebaseProjectId = process.env.FIREBASE_PROJECT_ID || "";
const firebaseJwks = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

async function requireUser(req, res, next) {
  if (!firebaseProjectId) return res.status(503).json({ error: { message: "Firebase Authentication is not configured." } });
  const auth = req.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: { message: "Sign in is required." } });
  try {
    const { payload } = await jwtVerify(auth.slice(7), firebaseJwks, {
      issuer: `https://securetoken.google.com/${firebaseProjectId}`,
      audience: firebaseProjectId
    });
    if (!payload.sub || typeof payload.sub !== "string") throw new Error("Missing user subject");
    req.user = { uid: payload.sub, email: payload.email || null };
    return next();
  } catch {
    return res.status(401).json({ error: { message: "Invalid or expired sign-in token." } });
  }
}

const limiter = rateLimit({
  windowMs: 60_000,
  limit: Number(process.env.RATE_LIMIT_PER_MINUTE || 20),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: req => req.user?.uid || req.ip
});

app.use((req, _res, next) => {
  if (process.env.VERCEL && req.url.startsWith("/api/")) req.url = req.url.slice(4);
  next();
});

app.get("/health", (_req, res) => res.json({
  ok: true,
  service: "RBEED AI API",
  aiConfigured: Boolean(apiKey),
  authConfigured: Boolean(firebaseProjectId)
}));

const allowedModels = new Set([
  "gemini-3-flash-preview",
  "gemini-3.1-flash-image",
  "gemini-2.5-flash-image",
  "gemini-2.5-flash-preview-tts"
]);

app.post(/^\/v1beta\/models\/([^:]+):(generateContent|streamGenerateContent)$/, requireUser, limiter, async (req, res) => {
  const model = req.params[0];
  const action = req.params[1];
  if (!allowedModels.has(model)) return res.status(404).json({ error: { message: "Unsupported model." } });
  if (!apiKey) return res.status(503).json({ error: { message: "Gemini API key is not configured." } });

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
      .json({ error: { message: "AI provider connection failed." } });
    return res.end();
  }
});

app.use((err, _req, res, _next) => {
  if (err.message === "Origin not allowed") return res.status(403).json({ error: { message: "Origin not allowed." } });
  console.error("Request error:", err.message);
  return res.status(400).json({ error: { message: "Could not process request." } });
});

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => console.log(`RBEED AI backend listening on ${port}`));
}

export default app;
