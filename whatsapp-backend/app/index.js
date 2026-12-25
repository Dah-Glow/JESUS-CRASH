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
const MAX_HITS = 120;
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

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "jesus-crash-v2-whatsapp",
    uptime_seconds: Math.round(process.uptime()),
    sessions_total: manager.sessions.size,
    sessions_connected: manager.liveCount(),
  });
});

app.post("/sessions/pair", async (req, res, next) => {
  try {
    const userId = String(req.body?.user_id || "");
    const phone = normalizePhone(req.body?.phone_number, req.body?.country_code);
    if (!userId) return res.status(400).json({ error: "BAD_REQUEST", message: "user_id is required." });
    if (!PHONE.test(phone)) {
      return res
        .status(400)
        .json({ error: "BAD_PHONE", message: "Enter the number in full international format without the plus sign." });
    }

    const result = await manager.startPairing({ userId, phone });
    if (result.error) return res.status(409).json({ error: result.error, message: result.message });

    const state = manager.status(result.session_ref);
    base44.invalidate(userId);
    return res.json({
      session_ref: result.session_ref,
      phone_number: phone,
      pairing_code: state?.pairing_code || null,
      expires_at: state?.expires_at || null,
      status: state?.status || "pending",
    });
  } catch (error) {
    next(error);
  }
});

app.get("/sessions/:ref", (req, res) => {
  const state = manager.status(req.params.ref);
  if (!state) return res.status(404).json({ error: "NOT_FOUND", message: "No live session for that reference." });
  res.json(state);
});

app.post("/sessions/:ref/reconnect", async (req, res, next) => {
  try {
    const result = await manager.reconnect(req.params.ref);
    if (result.error) return res.status(404).json({ error: result.error, message: "No live session for that reference." });
    res.json({ ok: true, status: manager.status(req.params.ref) });
  } catch (error) {
    next(error);
  }
});

app.post("/sessions/:ref/disconnect", async (req, res, next) => {
  try {
    const result = await manager.disconnect(req.params.ref);
    if (result.error) return res.status(404).json({ error: result.error, message: "No live session for that reference." });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.delete("/sessions/:ref", async (req, res, next) => {
  try {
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