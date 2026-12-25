import express from "express";
import { config, base44 } from "./runtime.js";
import { SessionManager } from "./sessions.js";
import { createMessageHandler } from "./commands.js";

process.umask(0o077);

const app = express();
app.use(express.json({ limit: "64kb" }));

// --- Auth: every route requires the shared backend key -----------------------
app.use((req, res, next) => {
  if (req.path === "/health") return next();
  if (req.get("x-api-key") !== config.apiKey) {
    return res.status(401).json({ error: "UNAUTHORIZED", message: "Invalid backend key." });
  }
  next();
});

// --- Simple in-memory rate limit --------------------------------------------
const hits = new Map();
const WINDOW_MS = 60_000;
const MAX_HITS = 240;
app.use((req, res, next) => {
  const key = req.ip || "unknown";
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || now - entry.at > WINDOW_MS) {
    hits.set(key, { at: now, count: 1 });
    return next();
  }
  entry.count += 1;
  if (entry.count > MAX_HITS) {
    return res.status(429).json({ error: "RATE_LIMITED", message: "Too many requests. Slow down." });
  }
  next();
});

// --- Per-user protection against duplicate connection requests --------------
const connectAttempts = new Map();
function connectLimit(userId) {
  const now = Date.now();
  const entry = connectAttempts.get(userId) || { at: 0, count: 0, windowStart: now };
  if (now - entry.windowStart > 10 * 60_000) {
    entry.count = 0;
    entry.windowStart = now;
  }
  if (now - entry.at < 5000) {
    return { ok: false, retry_after: Math.ceil((5000 - (now - entry.at)) / 1000) };
  }
  if (entry.count >= 10) {
    return { ok: false, retry_after: Math.ceil((entry.windowStart + 10 * 60_000 - now) / 1000) };
  }
  entry.at = now;
  entry.count += 1;
  connectAttempts.set(userId, entry);
  return { ok: true };
}

const manager = new SessionManager({
  onMessage: createMessageHandler(),
  onEvent: async (payload) => {
    await base44.event({ ...payload, event_type: payload.status });
  },
});

const PHONE = /^\d{8,15}$/;

// WhatsApp needs the full international number with no plus sign and no
// national trunk zero. The dashboard sends the dial code separately, so a
// number typed with the country code already in it must not be doubled.
function normalizePhone(raw, countryCode) {
  const digits = String(raw || "").replace(/\D/g, "");
  const dial = String(countryCode || "").replace(/\D/g, "");
  if (!dial) return digits.replace(/^0+/, "");
  if (digits.startsWith(dial)) return digits;
  return `${dial}${digits.replace(/^0+/, "")}`;
}

// Session routes are session-specific AND owner-specific: a session reference
// is useless without the user id it was created for.
function ownedSession(req, res) {
  const session = manager.get(req.params.ref);
  if (!session) {
    res.status(404).json({ error: "NOT_FOUND", message: "No live session for that reference." });
    return null;
  }
  const userId = String(req.query?.user_id || req.body?.user_id || "");
  if (!userId || userId !== session.userId) {
    res.status(403).json({ error: "FORBIDDEN", message: "That session belongs to another account." });
    return null;
  }
  return session;
}

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "jesus-crash-v2-whatsapp",
    version: "2.1.0",
    uptime_seconds: Math.round(process.uptime()),
    sessions_total: manager.sessions.size,
    sessions_connected: manager.liveCount(),
  });
});

// --- Start a connection job. Always answers immediately (202). --------------
async function handleConnect(req, res, next, forcedMethod) {
  try {
    const userId = String(req.body?.user_id || "");
    const method = forcedMethod || (req.body?.method === "pair" ? "pair" : "qr");
    if (!userId) return res.status(400).json({ error: "BAD_REQUEST", message: "user_id is required." });

    const limit = connectLimit(userId);
    if (!limit.ok) {
      return res.status(429).json({
        error: "RATE_LIMITED",
        message: `Too many connection attempts. Try again in ${limit.retry_after}s.`,
        retry_after: limit.retry_after,
      });
    }

    let phone = null;
    if (method === "pair") {
      phone = normalizePhone(req.body?.phone_number, req.body?.country_code);
      if (!PHONE.test(phone)) {
        return res
          .status(400)
          .json({ error: "BAD_PHONE", message: "Enter the number in full international format without the plus sign." });
      }
    }

    const result = await manager.start({ userId, phone, method });
    if (result.error) return res.status(409).json({ error: result.error, message: result.message });

    base44.invalidate(userId);
    return res.status(202).json({ accepted: true, ...result });
  } catch (error) {
    next(error);
  }
}

app.post("/sessions/connect", (req, res, next) => handleConnect(req, res, next));

// Legacy alias kept for older deployments of the dashboard.
app.post("/sessions/pair", (req, res, next) => handleConnect(req, res, next, "pair"));

app.get("/sessions/:ref", (req, res) => {
  const session = ownedSession(req, res);
  if (!session) return;
  res.json(manager.status(req.params.ref));
});

app.get("/sessions/:ref/qr", (req, res) => {
  const session = ownedSession(req, res);
  if (!session) return;
  const state = manager.status(req.params.ref);
  if (!state?.qr_image) {
    return res.status(404).json({ error: "QR_NOT_READY", message: "No QR code is ready yet. Try again in a moment." });
  }
  res.json({ qr_image: state.qr_image, qr_expires_at: state.qr_expires_at, status: state.status });
});

app.post("/sessions/:ref/qr/refresh", async (req, res, next) => {
  try {
    const session = ownedSession(req, res);
    if (!session) return;
    const result = await manager.refreshQr(req.params.ref);
    if (result.error) {
      return res.status(result.error === "ALREADY_CONNECTED" ? 409 : 404).json({ error: result.error, message: result.message });
    }
    return res.status(202).json({ accepted: true, status: manager.status(req.params.ref) });
  } catch (error) {
    next(error);
  }
});

app.post("/sessions/:ref/reconnect", async (req, res, next) => {
  try {
    const session = ownedSession(req, res);
    if (!session) return;
    const result = await manager.reconnect(req.params.ref);
    if (result.error) return res.status(404).json({ error: result.error, message: "No live session for that reference." });
    return res.status(202).json({ accepted: true, status: manager.status(req.params.ref) });
  } catch (error) {
    next(error);
  }
});

app.post("/sessions/:ref/disconnect", async (req, res, next) => {
  try {
    const session = ownedSession(req, res);
    if (!session) return;
    const result = await manager.disconnect(req.params.ref);
    if (result.error) return res.status(404).json({ error: result.error, message: "No live session for that reference." });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.post("/sessions/:ref/cancel", async (req, res, next) => {
  try {
    const session = ownedSession(req, res);
    if (!session) return;
    await manager.cancel(req.params.ref);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.delete("/sessions/:ref", async (req, res, next) => {
  try {
    const session = ownedSession(req, res);
    if (!session) return;
    await manager.cancel(req.params.ref);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.use((error, req, res, _next) => {
  console.error("[error]", error);
  res.status(500).json({ error: "INTERNAL", message: error.message || "Unexpected error." });
});

const server = app.listen(config.port, config.host, async () => {
  console.log(`[jesus-crash-v2] listening on :${config.port}`);
  const restored = await manager.restore();
  if (restored) console.log(`[jesus-crash-v2] restored ${restored} WhatsApp session(s)`);
});

function shutdown(signal) {
  console.log(`[jesus-crash-v2] ${signal} received, closing`);
  server.close(() => process.exit(0));
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));