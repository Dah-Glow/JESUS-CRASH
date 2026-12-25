import express from "express";
import { delay } from "@whiskeysockets/baileys";
import { config } from "../config.js";
import { openSocket } from "../socket.js";
import { countForUser, createEntry, sessions, setStatus } from "../store.js";
import { logger } from "../lib/logger.js";

const router = express.Router();

// Short wait only: the socket keeps working in the background and the dashboard
// picks the code up through /status, so the request never hangs.
const QR_WAIT_MS = 6_000;

// QR authentication. Returns as soon as the first real payload is rendered —
// the dashboard then polls /status for the transition to connected.
router.post("/", async (req, res) => {
  const { sessionKey, userId, name } = req.body || {};
  if (!sessionKey || !userId) {
    return res.status(400).json({ error: "sessionKey and userId are required." });
  }

  let entry = sessions.get(sessionKey);
  if (!entry && countForUser(userId) >= config.limits.maxSessionsPerUser) {
    return res.status(429).json({ error: "You have reached the session limit for this account." });
  }

  if (entry?.status === "connected") {
    return res.status(409).json({ error: "This session is already connected." });
  }

  if (!entry) entry = createEntry({ sessionKey, userId, method: "qr", name });
  entry.method = "qr";
  entry.userId = userId;

  try {
    if (!entry.sock) await openSocket(entry);
    const started = Date.now();
    while (Date.now() - started < QR_WAIT_MS) {
      if (entry.qr) {
        return res.json({ qr: entry.qr, expiresAt: entry.qrExpiresAt });
      }
      if (entry.status === "connected") {
        return res.json({ qr: null, connected: true });
      }
      await delay(300);
    }
    // Still initializing: the code arrives through the status poll.
    return res.json({ qr: null, pending: true, expiresAt: null });
  } catch (error) {
    setStatus(entry, "failed", { lastError: error.message });
    logger.error("qr start failed", { sessionKey, error: error.message });
    return res.status(503).json({ error: error.message || "Could not start the QR session." });
  }
});

export default router;