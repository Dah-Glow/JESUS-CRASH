import express from "express";
import fs from "node:fs";
import { delay } from "@whiskeysockets/baileys";
import { config } from "../config.js";
import { closeSocket, openSocket, requestPairingCodeFor } from "../socket.js";
import { publicEntry, removeEntry, sessionDir, sessions, setStatus } from "../store.js";
import { logger } from "../lib/logger.js";

const router = express.Router();

function entryOr404(req, res) {
  const entry = sessions.get(req.params.key);
  if (!entry) {
    res.status(404).json({ error: "Session not found on the backend." });
    return null;
  }
  return entry;
}

router.get("/", (_req, res) => {
  res.json({ sessions: [...sessions.values()].map(publicEntry) });
});

router.get("/:key/status", (req, res) => {
  const entry = entryOr404(req, res);
  if (!entry) return;
  entry.lastSeenAt = new Date().toISOString();
  res.json(publicEntry(entry));
});

router.post("/:key/refresh", async (req, res) => {
  const entry = entryOr404(req, res);
  if (!entry) return;

  try {
    if (entry.method === "pairing") {
      if (entry.registered) return res.status(409).json({ error: "This session is already linked." });
      const { code, expiresAt } = await requestPairingCodeFor(entry, entry.phone);
      return res.json({ code, expiresAt });
    }

    await closeSocket(entry);
    entry.qr = null;
    entry.qrExpiresAt = null;
    setStatus(entry, "initializing");
    await openSocket(entry);
    // Stay well under the dashboard's request budget: a fresh QR normally
    // arrives in a few seconds, and /status keeps delivering it anyway.
    const started = Date.now();
    while (Date.now() - started < 10_000) {
      if (entry.qr) return res.json({ qr: entry.qr, expiresAt: entry.qrExpiresAt });
      await delay(300);
    }
    return res.status(504).json({ error: "No fresh QR code arrived in time. Check the connection again in a moment." });
  } catch (error) {
    logger.error("refresh failed", { key: req.params.key, error: error.message });
    return res.status(503).json({ error: error.message });
  }
});

router.post("/:key/reconnect", async (req, res) => {
  const entry = entryOr404(req, res);
  if (!entry) return;
  if (!fs.existsSync(sessionDir(entry.sessionKey))) {
    return res.status(409).json({ error: "No stored credentials for this session. Link the number again." });
  }
  try {
    await closeSocket(entry);
    setStatus(entry, "reconnecting");
    await openSocket(entry);
    return res.json({ ok: true, status: entry.status });
  } catch (error) {
    setStatus(entry, "failed", { lastError: error.message });
    return res.status(503).json({ error: error.message });
  }
});

router.post("/:key/disconnect", async (req, res) => {
  const entry = entryOr404(req, res);
  if (!entry) return;
  await closeSocket(entry);
  setStatus(entry, "disconnected");
  return res.json({ ok: true });
});

router.delete("/:key", async (req, res) => {
  const entry = entryOr404(req, res);
  if (!entry) return;
  await closeSocket(entry, { logout: true });
  try {
    fs.rmSync(sessionDir(entry.sessionKey), { recursive: true, force: true });
  } catch (error) {
    logger.warn("session dir delete failed", { error: error.message });
  }
  removeEntry(entry.sessionKey);
  return res.json({ ok: true });
});

export default router;