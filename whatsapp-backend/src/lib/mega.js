import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { config } from "../config.js";
import { logger } from "./logger.js";
import { megaConfig } from "./settings.js";
import { ensureDir, sessionDir } from "../store.js";

// Encrypted, local-first storage for session snapshots.
// The Render persistent disk stays the primary credential store; these backups
// are optional disaster recovery and are never shared by public link.

function keyFromSecret() {
  if (!config.backupKey || config.backupKey.length < 16) return null;
  return crypto.scryptSync(config.backupKey, "knightflow-backup", 32);
}

export function encryptBuffer(buffer) {
  const key = keyFromSecret();
  if (!key) throw new Error("BACKUP_KEY is not set (needs 16+ characters).");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}

export function decryptBuffer(buffer) {
  const key = keyFromSecret();
  if (!key) throw new Error("BACKUP_KEY is not set (needs 16+ characters).");
  const iv = buffer.subarray(0, 12);
  const tag = buffer.subarray(12, 28);
  const data = buffer.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

function manifestFor(sessionKey) {
  const dir = sessionDir(sessionKey);
  if (!fs.existsSync(dir)) throw new Error("Session directory not found.");
  const files = {};
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isFile()) files[name] = fs.readFileSync(full).toString("base64");
  }
  return Buffer.from(JSON.stringify({ sessionKey, createdAt: new Date().toISOString(), files }));
}

async function pushToMega(id, buffer) {
  const mega = megaConfig();
  if (!mega.email || !mega.password) return null;
  try {
    const { Storage } = await import("megajs");
    const storage = new Storage({ email: mega.email, password: mega.password });
    if (typeof storage.login === "function") await storage.login();
    else await storage.ready;
    const folder = await storage.mkdir(mega.folder).catch(() => null);
    const file = await storage.upload({ name: `${id}.enc`, size: buffer.length }, buffer).complete;
    if (folder) await file.link?.(folder.handle);
    return file?.handle || null;
  } catch (error) {
    logger.warn("mega upload skipped", { error: error.message });
    return null;
  }
}

export async function uploadBackup(sessionKey) {
  const dir = ensureDir(config.backupDir);
  const manifest = manifestFor(sessionKey);
  const encrypted = encryptBuffer(manifest);
  const id = `${sessionKey}-${Date.now()}`;
  fs.writeFileSync(path.join(dir, `${id}.enc`), encrypted);
  const remoteHandle = await pushToMega(id, encrypted);
  const meta = {
    id,
    sessionKey,
    size: encrypted.length,
    createdAt: new Date().toISOString(),
    remote: remoteHandle ? "mega" : "local",
  };
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(meta, null, 2));
  logger.info("session backup written", { id, size: encrypted.length });
  return meta;
}

export function listBackups() {
  const dir = ensureDir(config.backupDir);
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function downloadBackup(id) {
  const dir = ensureDir(config.backupDir);
  const file = path.join(dir, `${id}.enc`);
  if (!fs.existsSync(file)) throw new Error("Backup not found.");
  return JSON.parse(decryptBuffer(fs.readFileSync(file)).toString("utf8"));
}

export function deleteBackup(id) {
  const dir = ensureDir(config.backupDir);
  for (const suffix of [".enc", ".json"]) {
    const file = path.join(dir, `${id}${suffix}`);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
  return { ok: true };
}