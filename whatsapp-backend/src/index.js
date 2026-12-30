import crypto from "node:crypto";
import express from "express";
import { delay } from "@whiskeysockets/baileys";
import { readFile } from "node:fs/promises";
import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { hasCredentials, rehydrate, sessions, setStatus, stats } from "./store.js";
import { closeSocket, openSocket } from "./socket.js";
import { loadMenuConfig } from "./lib/menu-store.js";
import { loadSettings } from "./lib/settings.js";
import { deleteBackup, downloadBackup, listBackups, uploadBackup } from "./lib/mega.js";
import pairRouter from "./routes/pair.js";
import qrRouter from "./routes/qr.js";
import sessionsRouter from "./routes/sessions.js";
import configRouter from "./routes/config.js";
import botRouter from "./routes/bot.js";
import updatesRouter from "./routes/updates.js";
import { activateInstalled, startUpdateScheduler } from "./lib/update-manager.js";
import { recordProcessStart, markProcessStopped } from "./lib/bot-statistics.js";

process.umask(0o077);

// Report the package actually installed in Render, not only package.json's range.
let installedBaileysVersion = "unknown";
try {
  const installedPackage = JSON.parse(
    await readFile(new URL("../node_modules/@whiskeysockets/baileys/package.json", import.meta.url), "utf8"),
  );
  installedBaileysVersion = installedPackage.version || "unknown";
} catch (error) {
  logger.warn("could not read installed Baileys version", { error: error.message });
}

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

app.get("/", (_req, res) => {
  res.redirect(302, "/health");
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    version: config.version,
    baileysVersion: installedBaileysVersion,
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
app.use("/api/bot", botRouter);
app.use("/api/updates", updatesRouter);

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
    baileysVersion: installedBaileysVersion,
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
loadSettings();
loadMenuConfig();

// Approved downloaded commands are re-registered before any socket opens, so a
// restart keeps them without ever re-importing a file the owner rejected.
activateInstalled().catch((error) => logger.warn("installed command restore failed", { error: error.message }));
startUpdateScheduler();

// Bring stored sessions back online after a restart, staggered so a fresh boot
// never opens every socket at once. Each session keeps its own credentials.
async function resumeStoredSessions() {
  const stored = [...sessions.values()].filter((entry) =>
    hasCredentials(entry.sessionKey) &&
    !entry.manualReconnectRequired &&
    !entry.requiresRelink
  );
  const stopped = [...sessions.values()].filter((entry) =>
    hasCredentials(entry.sessionKey) &&
    (entry.manualReconnectRequired || entry.requiresRelink)
  );
  if (stopped.length) {
    logger.warn("not auto-resuming sessions that require owner action", {
      count: stopped.length,
    });
  }
  if (!stored.length) return;
  logger.info(`resuming ${stored.length} stored session(s)`);
  for (const entry of stored) {
    if (entry.sock) continue;
    setStatus(entry, "reconnecting");
    openSocket(entry).catch((error) => {
      stats.errors += 1;
      setStatus(entry, "failed", { lastError: error.message });
      logger.error("session resume failed", { sessionKey: entry.sessionKey, error: error.message });
    });
    await delay(1200);
  }
}

const server = app.listen(config.port, () => {
  logger.info(`JESUS-CRASH-V2 backend listening on :${config.port}`, { version: config.version });
  resumeStoredSessions().catch((error) => logger.error("session resume crashed", { error: error.message }));
});

let shutdownPromise = null;
function shutdown(signal) {
  if (shutdownPromise) return shutdownPromise;
  shutdownPromise = (async () => {
    logger.info(`received ${signal}, flushing auth writes and closing WhatsApp sockets`);
    server.close();
    const results = await Promise.allSettled(
      [...sessions.values()].map((entry) => closeSocket(entry)),
    );
    const failed = results.filter((result) => result.status === "rejected").length;\n    for (const entry of sessions.values()) markProcessStopped(entry.sessionKey);
    logger.info("graceful WhatsApp shutdown complete", {
      sessions: results.length,
      closeFailures: failed,
      credentialsDeleted: false,
    });
    process.exit(0);
  })();
  setTimeout(() => {
    logger.error("graceful shutdown deadline reached", { signal });
    process.exit(1);
  }, 12_000).unref();
  return shutdownPromise;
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