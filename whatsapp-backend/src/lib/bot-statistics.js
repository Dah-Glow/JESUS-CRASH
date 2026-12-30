import fs from "node:fs";
import path from "node:path";

import { config } from "../config.js";

let baileysVersion = "unknown";
try {
  const packagePath = new URL("../../node_modules/@whiskeysockets/baileys/package.json", import.meta.url);
  baileysVersion = JSON.parse(fs.readFileSync(packagePath, "utf8")).version || "unknown";
} catch {}

const dir = path.join(config.dataDir, "statistics");
const fileFor = (key) => path.join(dir, `${String(key || "default").replace(/[^a-zA-Z0-9_-]/g, "_")}.json`);

function fresh() {
  return {
    firstConnectedAt: null, connectedSince: null, lastDisconnectedAt: null,
    lastReconnectedAt: null, whatsappDisconnects: 0, successfulReconnects: 0,
    crashes: 0, restarts: 0, downtimeMs: 0, downtimeStartedAt: null,
    messagesProcessed: 0, commandsExecuted: 0, errors: 0,
    running: false, updatedAt: new Date().toISOString(),
  };
}
function read(key) {
  try { return { ...fresh(), ...JSON.parse(fs.readFileSync(fileFor(key), "utf8")) }; }
  catch { return fresh(); }
}
function write(key, data) {
  data.updatedAt = new Date().toISOString();
  fs.mkdirSync(dir, { recursive: true });
  const file = fileFor(key);
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(temp, file);
}
function change(key, fn) { const data = read(key); fn(data); write(key, data); return data; }

export function recordProcessStart(key) {
  return change(key, (d) => {
    if (d.running) d.crashes += 1;
    if (d.connectedSince) {
      d.whatsappDisconnects += 1;
      d.connectedSince = null;
      d.lastDisconnectedAt = new Date().toISOString();
      d.downtimeStartedAt = Date.now();
    }
    d.restarts += 1;
    d.running = true;
  });
}
export function markProcessStopped(key) {
  change(key, (d) => { d.running = false; });
}
export function recordConnected(key) {
  return change(key, (d) => {
    const now = Date.now();
    if (!d.firstConnectedAt) d.firstConnectedAt = new Date(now).toISOString();
    if (d.downtimeStartedAt) {
      d.downtimeMs += Math.max(0, now - d.downtimeStartedAt);
      d.downtimeStartedAt = null;
    }
    if (d.lastDisconnectedAt) {
      d.successfulReconnects += 1;
      d.lastReconnectedAt = new Date(now).toISOString();
    }
    d.connectedSince = new Date(now).toISOString();
  });
}
export function recordDisconnected(key) {
  return change(key, (d) => {
    if (d.connectedSince) {
      d.whatsappDisconnects += 1;
      d.connectedSince = null;
      d.lastDisconnectedAt = new Date().toISOString();
      d.downtimeStartedAt = Date.now();
    }
  });
}
export function recordMessage(key) { change(key, (d) => { d.messagesProcessed += 1; }); }
export function recordCommand(key) { change(key, (d) => { d.commandsExecuted += 1; }); }
export function recordError(key) { change(key, (d) => { d.errors += 1; }); }

export function getBotStatistics(key, status = "unknown") {
  const d = read(key);
  const now = Date.now();
  const connectedMs = d.connectedSince ? Math.max(0, now - Date.parse(d.connectedSince)) : 0;
  const downtimeMs = d.downtimeMs + (d.downtimeStartedAt ? Math.max(0, now - d.downtimeStartedAt) : 0);
  const duration = (ms) => {
    const total = Math.floor(ms / 1000);
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    return `${days}d ${hours}h ${minutes}m`;
  };
  return {
    ...d, connectionDuration: duration(connectedMs), downtime: duration(downtimeMs),
    currentStatus: status, baileysVersion,
  };
}
