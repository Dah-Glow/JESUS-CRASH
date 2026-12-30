import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { recordProcessStart } from "./lib/bot-statistics.js";

// In-memory registry of live sockets, mirrored to disk so metadata survives a restart.
export const sessions = new Map();

export const stats = {
  startedAt: Date.now(),
  errors: 0,
  reconnects: 0,
  executions: 0,
  pairings: 0,
  qrCodes: 0,
};

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function sessionDir(key) {
  return path.join(config.dataDir, key);
}

export function hasCredentials(key) {
  const dir = sessionDir(key);
  return fs.existsSync(path.join(dir, "auth.sqlite")) || fs.existsSync(path.join(dir, "creds.json"));
}

const registryFile = () => path.join(ensureDir(config.dataDir), "registry.json");

function persist() {
  try {
    const data = {};
    for (const [key, entry] of sessions.entries()) {
      data[key] = {
        sessionKey: key,
        userId: entry.userId,
        method: entry.method,
        phone: entry.phone,
        name: entry.name,
        createdAt: entry.createdAt,
        connectedAt: entry.connectedAt,
        registered: Boolean(entry.registered),
        greetedAt: entry.greetedAt || null,
        requiresRelink: Boolean(entry.requiresRelink),
        manualReconnectRequired: Boolean(entry.manualReconnectRequired),
      };
    }
    fs.writeFileSync(registryFile(), JSON.stringify(data, null, 2));
  } catch (error) {
    logger.warn("registry persist failed", { error: error.message });
  }
}

export function createEntry({ sessionKey, userId, method, phone, name }) {
  const entry = {
    sessionKey,
    userId,
    method,
    phone: phone || "",
    name: name || "WhatsApp session",
    status: "initializing",
    health: "good",
    qr: null,
    qrExpiresAt: null,
    code: null,
    codeExpiresAt: null,
    connectedAt: null,
    lastError: null,
    lastSeenAt: null,
    createdAt: new Date().toISOString(),
    reconnects: 0,
    consecutiveReconnects: 0,
    sock: null,
    pairing: null,
    registered: false,
    greetedAt: null,
    requiresRelink: false,
    manualReconnectRequired: false,
  };
  sessions.set(sessionKey, entry);
  recordProcessStart(sessionKey);
  persist();
  return entry;
}

export function removeEntry(sessionKey) {
  sessions.delete(sessionKey);
  persist();
}

export function setStatus(entry, status, extra = {}) {
  entry.status = status;
  if (status === "connected") {
    entry.health = "good";
    entry.connectedAt = entry.connectedAt || new Date().toISOString();
    entry.lastError = null;
    entry.qr = null;
    entry.qrExpiresAt = null;
  }
  if (status === "failed") entry.health = "poor";
  if (status === "reconnecting") entry.health = "degraded";
  Object.assign(entry, extra);
  entry.lastSeenAt = new Date().toISOString();
  persist();
}

export function publicEntry(entry) {
  if (!entry) return null;
  return {
    sessionKey: entry.sessionKey,
    userId: entry.userId,
    name: entry.name,
    method: entry.method,
    status: entry.status,
    health: entry.health,
    phoneMasked: maskPhone(entry.phone),
    connectedAt: entry.connectedAt,
    lastError: entry.lastError,
    requiresRelink: Boolean(entry.requiresRelink),
    manualReconnectRequired: Boolean(entry.manualReconnectRequired),
    lastSeenAt: entry.lastSeenAt,
    createdAt: entry.createdAt,
    reconnects: entry.reconnects,
    qr: entry.qr,
    code: entry.code,
    expiresAt: entry.method === "pairing" ? entry.codeExpiresAt : entry.qrExpiresAt,
  };
}

export function maskPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  return `+${"•".repeat(Math.max(3, digits.length - 4))}${digits.slice(-4)}`;
}

// Rebuild the registry from disk on boot: every stored credential set becomes a
// disconnected session that can be reconnected without re-pairing.
export function rehydrate() {
  ensureDir(config.dataDir);
  let stored = {};
  try {
    if (fs.existsSync(registryFile())) stored = JSON.parse(fs.readFileSync(registryFile(), "utf8"));
  } catch (error) {
    logger.warn("registry read failed", { error: error.message });
  }

  const dirs = fs
    .readdirSync(config.dataDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && hasCredentials(d.name))
    .map((d) => d.name);

  for (const key of dirs) {
    const meta = stored[key] || {};
    sessions.set(key, {
      sessionKey: key,
      userId: meta.userId || null,
      method: meta.method || "qr",
      phone: meta.phone || "",
      name: meta.name || "WhatsApp session",
      status: "disconnected",
      health: "degraded",
      qr: null,
      qrExpiresAt: null,
      code: null,
      codeExpiresAt: null,
      connectedAt: meta.connectedAt || null,
      lastError: null,
      lastSeenAt: null,
      createdAt: meta.createdAt || new Date().toISOString(),
      reconnects: 0,
      consecutiveReconnects: Number(meta.consecutiveReconnects) || 0,
      sock: null,
      pairing: null,
      registered: Boolean(meta.registered),
      // Only a timestamp written after a successful send counts as greeted, so
      // sessions from before this field existed still get exactly one delivery.
      greetedAt: meta.greetedAt || null,
      requiresRelink: Boolean(meta.requiresRelink),
      manualReconnectRequired: Boolean(meta.manualReconnectRequired),
    });
  }
  logger.info(`rehydrated ${dirs.length} stored session(s)`);
}

export function countForUser(userId) {
  let count = 0;
  for (const entry of sessions.values()) if (entry.userId === userId) count += 1;
  return count;
}