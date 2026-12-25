import express from "express";
import pn from "awesome-phonenumber";
import { config } from "../config.js";
import { openSocket, requestPairingCodeFor } from "../socket.js";
import { countForUser, createEntry, sessions, setStatus } from "../store.js";
import { logger } from "../lib/logger.js";

const router = express.Router();

// Phone-number pairing. Never deletes an existing session directory: valid
// credentials are reused, and a duplicate request inside the TTL returns the
// same code instead of opening a second socket.
router.post("/", async (req, res) => {
  const { sessionKey, userId, phone, name } = req.body || {};

  if (!sessionKey || !userId || !phone) {
    return res.status(400).json({ error: "sessionKey, userId and phone are required." });
  }

  const cleaned = String(phone).replace(/[^0-9]/g, "");
  if (cleaned.length < 7 || cleaned.length > 15) {
    return res.status(400).json({ error: "Enter your full international number (digits only, e.g. 15551234567)." });
  }

  const parsed = pn(`+${cleaned}`);
  if (!parsed.isValid()) {
    return res.status(400).json({
      error: "That phone number is not valid. Use the full international format without + or spaces.",
    });
  }
  const e164 = parsed.getNumber("e164").replace("+", "");

  let entry = sessions.get(sessionKey);

  if (!entry && countForUser(userId) >= config.limits.maxSessionsPerUser) {
    return res.status(429).json({ error: "You have reached the session limit for this account." });
  }

  if (entry) {
    if (entry.status === "connected") {
      return res.status(409).json({ error: "This session is already connected. Use reconnect instead." });
    }
    if (entry.code && entry.codeExpiresAt && new Date(entry.codeExpiresAt) > new Date()) {
      return res.json({ code: entry.code, expiresAt: entry.codeExpiresAt, reused: true });
    }
  } else {
    entry = createEntry({ sessionKey, userId, method: "pairing", phone: e164, name });
  }

  entry.method = "pairing";
  entry.phone = e164;
  entry.userId = userId;

  try {
    if (!entry.sock) await openSocket(entry);
  } catch (error) {
    setStatus(entry, "failed", { lastError: error.message });
    logger.error("pairing socket failed", { sessionKey, error: error.message });
    return res.status(503).json({ error: error.message || "Failed to start the pairing socket." });
  }

  // Never block the dashboard on Baileys: requesting a code needs the socket
  // open (often several seconds, longer on a cold start), so it runs in the
  // background and the dashboard picks the code up through /status.
  requestPairingCodeFor(entry, e164)
    .then(({ expiresAt }) => logger.info("pairing code ready", { sessionKey, expiresAt }))
    .catch((error) => {
      setStatus(entry, "failed", { lastError: error.message });
      logger.error("pairing failed", { sessionKey, error: error.message });
    });

  return res.status(202).json({ pending: true, code: entry.code || null, expiresAt: entry.codeExpiresAt || null });
});

export default router;