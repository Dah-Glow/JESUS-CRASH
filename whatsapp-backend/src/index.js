import crypto from "node:crypto";
import express from "express";
import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { rehydrate, sessions, stats } from "./store.js";
import { loadMenuConfig } from "./lib/menu-store.js";
import { deleteBackup, downloadBackup, listBackups, uploadBackup } from "./lib/mega.js";
import pairRouter from "./routes/pair.js";
import qrRouter from "./routes/qr.js";
import sessionsRouter from "./routes/sessions.js";
import configRouter from "./routes/config.js";

process.umask(0o077);

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", true);
app.use(express.json({ limit: "1mb" }));

app.use((req, res, next) => {
  res.setHeader("x-content-type-options", "nosniff");
  res.setHeader("referrer-policy", "no-referrer");
  res.setHeader("cache-control", "no-store");
  next();
});

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

const requireSecret = (req, res, next) => {
  const provided = req.get("x-knightflow-secret") || "";
  if (!config.secret || !safeEqual(provided, config.secret)) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  return next();
};

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    version: config.version,
    uptimeSeconds: Math.floor((Date.now() - stats.startedAt) / 1000),
    sessions: sessions.size,
    connected: [...sessions.values()].filter((s) => s.status === "connected").length,
  });
});

app.use("/api", requireSecret);

app.use("/api/pair", pairRouter);
app.use("/api/qr", qrRouter);
app.use("/api/sessions", sessionsRouter);
app.use("/api/config", configRouter);

app.get("/api/stats", (_req, res) => {
  res.json({
    uptimeSeconds: Math.floor((Date.now() - stats.startedAt) / 1000),
    sessions: sessions.size,
    connected: [...sessions.values()].filter((s) => s.status === "connected").length,
    errors: stats.errors,
    reconnects: stats.reconnects,
    executions: stats.executions,
    pairings: stats.pairings,
    qrCodes: stats.qrCodes,
    version: config.version,
  });
});

app.get("/api/logs", (_req, res) => {
  res.json({ logs: logger.recent(200) });
});

app.get("/api/backups", (_req, res) => {
  res.json({ backups: listBackups() });
});

app.post("/api/backup/:key", async (req, res) => {
  try {
    const meta = await uploadBackup(req.params.key);
    res.json({ ok: true, backup: meta });
  } catch (error) {
    logger.error("backup failed", { error: error.message });
    res.status(400).json({ error: error.message });
  }
});

app.get("/api/backups/:id", (req, res) => {
  try {
    res.json({ ok: true, backup: downloadBackup(req.params.id) });
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
});

app.delete("/api/backups/:id", (req, res) => {
  try {
    res.json(deleteBackup(req.params.id));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.use((error, _req, res, _next) => {
  stats.errors += 1;
  logger.error("unhandled request error", { error: error.message });
  if (res.headersSent) return;
  res.status(500).json({ error: "Internal error" });
});

rehydrate();
loadMenuConfig();

const server = app.listen(config.port, () => {
  logger.info(`JESUS-CRASH-V2 backend listening on :${config.port}`, { version: config.version });
});

function shutdown(signal) {
  logger.info(`received ${signal}, closing`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 8000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// Baileys throws benign stream errors during reconnects; ignore those, log the rest.
process.on("uncaughtException", (error) => {
  const text = String(error);
  const benign = [
    "conflict",
    "not-authorized",
    "Socket connection timeout",
    "rate-overlimit",
    "Connection Closed",
    "Timed Out",
    "Value not found",
    "Stream Errored",
    "statusCode: 515",
    "statusCode: 503",
  ];
  if (benign.some((token) => text.includes(token))) return;
  stats.errors += 1;
  logger.error("uncaught exception", { error: text });
});

process.on("unhandledRejection", (reason) => {
  stats.errors += 1;
  logger.error("unhandled rejection", { error: String(reason) });
});