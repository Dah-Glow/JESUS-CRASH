import fs from "node:fs";
import path from "node:path";
import { config } from "../config.js";
import { logger } from "./logger.js";

// Mega backup credentials can be entered from the admin dashboard instead of
// Render environment variables. They are written to the persistent disk with
// owner-only permissions and are never returned to a client: the dashboard only
// ever sees whether they are set, a masked email and the folder.

const FILE = process.env.SETTINGS_FILE || path.join(path.dirname(config.dataDir), "settings.json");

let stored = {};

export function loadSettings() {
  try {
    if (!fs.existsSync(FILE)) return;
    const parsed = JSON.parse(fs.readFileSync(FILE, "utf8"));
    stored = parsed && typeof parsed === "object" ? parsed : {};
  } catch (error) {
    logger.warn("settings file unreadable", { error: error.message });
    stored = {};
  }
}

export function megaConfig() {
  const mega = stored.mega || {};
  return {
    email: mega.email || config.mega.email || "",
    password: mega.password || config.mega.password || "",
    folder: mega.folder || config.mega.folder || "/knightflow-backups",
  };
}

export function maskEmail(email) {
  const [name, domain] = String(email || "").split("@");
  if (!name || !domain) return "";
  const visible = name.slice(0, 2);
  return `${visible}${"•".repeat(Math.max(2, name.length - visible.length))}@${domain}`;
}

export function publicMega() {
  const current = megaConfig();
  return {
    configured: Boolean(current.email && current.password),
    email: maskEmail(current.email),
    folder: current.folder,
    source: stored.mega?.email ? "dashboard" : current.email ? "environment" : "none",
  };
}

export function saveMegaSettings({ email, password, folder } = {}) {
  const nextEmail = String(email || "").trim();
  if (!nextEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(nextEmail)) {
    throw new Error("Enter the Mega account email address.");
  }

  const nextPassword = String(password || "");
  const previous = stored.mega || {};
  if (!nextPassword && !previous.password && !config.mega.password) {
    throw new Error("Enter the Mega account password.");
  }

  stored.mega = {
    email: nextEmail,
    // An empty field keeps the password already stored (or the one from the
    // environment) so the dashboard never has to echo it back.
    password: nextPassword || previous.password || "",
    folder: String(folder || previous.folder || "").trim() || megaConfig().folder,
  };

  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(stored, null, 2), { mode: 0o600 });
  logger.info("mega settings saved", { email: maskEmail(nextEmail) });
  return publicMega();
}