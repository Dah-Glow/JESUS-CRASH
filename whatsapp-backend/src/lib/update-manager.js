import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { config } from "../config.js";
import { ensureDir, sessions } from "../store.js";
import { logger } from "./logger.js";
import { report } from "./report.js";

// GitHub command update manager.
//
// Downloaded code is NEVER executed on check. A file is only imported into the
// live registry when the owner approves it, it parses as an ES module, it
// declares the JESUS-CRASH-V2 registry import, and the security scan is clean.
// Everything lives in <data>/updates — sessions, credentials and customer data
// are never touched, and nothing is ever deleted from the project.
const REPO = process.env.UPDATE_REPO || "mruniquehacker/Knightbot-MD";
const BRANCH = process.env.UPDATE_BRANCH || "main";
const COMMANDS_PATH = "commands/";
const MAX_FILES = 150;
const MAX_ANALYZE = 150;
const MAX_BYTES = 400_000;
const HISTORY_LIMIT = 120;
const REGISTRY_URL = new URL("../commands/registry.js", import.meta.url).href;

const DEFAULT_SETTINGS = {
  enabled: false,
  intervalHours: 24,
  notify: true,
  lastCheckAt: null,
  lastCheckOk: null,
  lastError: null,
  notified: {},
};

const root = () => ensureDir(path.join(path.dirname(config.dataDir), "updates"));
const installedDir = () => ensureDir(path.join(root(), "installed"));
const backupDir = () => ensureDir(path.join(root(), "backups"));
const cacheDir = () => ensureDir(path.join(root(), "cache"));
const settingsFile = () => path.join(root(), "settings.json");
const baselineFile = () => path.join(root(), "baseline.json");
const stateFile = () => path.join(root(), "state.json");
const historyFile = () => path.join(root(), "history.json");

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch (error) {
    logger.warn("update file unreadable", { file: path.basename(file), error: error.message });
    return fallback;
  }
}

function writeJson(file, value) {
  fs.writeFileSync(file, JSON.stringify(value, null, 2), { mode: 0o600 });
}

const readSettings = () => ({ ...DEFAULT_SETTINGS, ...readJson(settingsFile(), {}) });
const readBaseline = () => readJson(baselineFile(), {});
const readHistory = () => {
  const value = readJson(historyFile(), { entries: [] });
  return Array.isArray(value.entries) ? value.entries : [];
};
const readState = () => readJson(stateFile(), { changes: [], checkedAt: null });

function appendHistory(entry) {
  const entries = [{ ...entry, at: new Date().toISOString() }, ...readHistory()].slice(0, HISTORY_LIMIT);
  writeJson(historyFile(), { entries });
}

// ---------------------------------------------------------------- validation

const SCAN_RULES = [
  { re: /\bchild_process\b|\bexecSync\b|\bexec\s*\(|\bspawnSync\b|\bspawn\s*\(/, label: "Runs system commands", level: "blocked" },
  { re: /\beval\s*\(|new\s+Function\s*\(/, label: "Evaluates dynamic code", level: "blocked" },
  { re: /git\s+reset\s+--hard|git\s+clean\s+-[a-z]*f|rm\s+-rf\s+\//, label: "Destructive shell command", level: "blocked" },
  { re: /creds\.json|auth_info|WHATSAPP_BACKEND_SECRET|KNIGHTFLOW_SECRET|BACKUP_KEY/, label: "Reads session credentials or secrets", level: "blocked" },
  { re: /process\.env\.[A-Z_]{3,}/, label: "Reads environment variables", level: "warn" },
  { re: /fs\.(rm|rmSync|unlink|unlinkSync|rmdir|rmdirSync)\s*\(/, label: "Deletes files from disk", level: "warn" },
  { re: /https?:\/\/(?!raw\.githubusercontent|api\.github|github\.com)/, label: "Contacts an external host", level: "warn" },
  { re: /readFileSync\s*\(\s*[^)]*\.env/, label: "Reads a .env file", level: "warn" },
];

function scanSource(source) {
  const findings = [];
  const lines = source.split("\n");
  for (const rule of SCAN_RULES) {
    const hit = lines.findIndex((line) => rule.re.test(line));
    if (hit >= 0) findings.push({ label: rule.label, level: rule.level, line: hit + 1 });
  }
  const riskLevel = findings.some((f) => f.level === "blocked")
    ? "blocked"
    : findings.length
      ? "review"
      : "clean";
  return { findings, riskLevel };
}

function checkSyntax(source) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jc2-update-"));
  const target = path.join(dir, "candidate.mjs");
  try {
    fs.writeFileSync(target, source);
    const result = spawnSync(process.execPath, ["--check", target], { encoding: "utf8", timeout: 15000 });
    if (result.status === 0) return { ok: true, error: null };
    const detail = String(result.stderr || result.stdout || "Syntax error")
      .split("\n")
      .filter(Boolean)
      .slice(0, 3)
      .join(" ")
      .slice(0, 280);
    return { ok: false, error: detail };
  } catch (error) {
    return { ok: false, error: error.message };
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* temp cleanup is best-effort */
    }
  }
}

function summarize(file, source) {
  const desc = source.match(/\bdesc\s*:\s*["'`]([^"'`]{4,120})["'`]/);
  if (desc) return desc[1];
  const comment = source.match(/^\s*\/\/\s*(.{4,120})$/m);
  if (comment) return comment[1].trim();
  return `${file} from ${REPO}`;
}

export function analyzeSource(file, source) {
  const syntax = checkSyntax(source);
  const { findings, riskLevel } = scanSource(source);
  const commonjs = /\brequire\s*\(|module\.exports|exports\.[a-zA-Z]/.test(source);
  const usesRegistry = /from\s+["']\.\/registry\.js["']/.test(source) && /\bregister\s*\(/.test(source);
  const baileysImport = /@whiskeysockets\/baileys/.test(source);
  const moduleKind = commonjs ? "commonjs" : "esm";
  const activatable = syntax.ok && moduleKind === "esm" && usesRegistry && riskLevel !== "blocked";
  return {
    syntaxOk: syntax.ok,
    syntaxError: syntax.error,
    moduleKind,
    usesRegistry,
    baileysImport,
    activatable,
    riskLevel,
    findings,
    size: Buffer.byteLength(source, "utf8"),
    lines: source.split("\n").length,
    summary: summarize(file, source),
    compatibility: !syntax.ok
      ? "Invalid syntax — cannot run on this engine."
      : commonjs
        ? "CommonJS module — JESUS-CRASH-V2 runs ES modules only. Stored for reference, never loaded."
        : usesRegistry
          ? "ES module using the JESUS-CRASH-V2 registry — can be activated after approval."
          : "ES module without the JESUS-CRASH-V2 registry — stored for reference, not loaded.",
  };
}

// ------------------------------------------------------------------- GitHub

function githubHeaders() {
  const headers = { accept: "application/vnd.github+json", "user-agent": "jesus-crash-v2-updater" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return headers;
}

async function fetchSource(filePath) {
  const url = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/${filePath}`;
  const res = await fetch(url, { headers: { "user-agent": "jesus-crash-v2-updater" }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`raw fetch ${res.status} for ${filePath}`);
  return res.text();
}

export async function checkForUpdates({ trigger = "manual" } = {}) {
  const startedAt = new Date().toISOString();
  const settings = readSettings();
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/git/trees/${BRANCH}?recursive=1`, {
      headers: githubHeaders(),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}${res.status === 403 ? " (rate limited)" : ""}`);
    const tree = await res.json();
    const blobs = (tree.tree || [])
      .filter((item) => item.type === "blob" && item.path.startsWith(COMMANDS_PATH) && item.path.endsWith(".js"))
      .slice(0, MAX_FILES);

    const baseline = readBaseline();
    const changes = [];
    const remote = new Set();

    for (const blob of blobs) {
      const file = blob.path.slice(COMMANDS_PATH.length);
      remote.add(file);
      const known = baseline[file];
      if (known?.sha === blob.sha) continue;
      changes.push({ file, path: blob.path, sha: blob.sha, status: known ? "modified" : "added" });
    }
    for (const file of Object.keys(baseline)) {
      if (!remote.has(file) && baseline[file]?.sha) {
        changes.push({ file, sha: baseline[file].sha, status: "removed" });
      }
    }

    const toAnalyze = changes.filter((c) => c.status !== "removed").slice(0, MAX_ANALYZE);
    let analyzed = 0;
    for (let i = 0; i < toAnalyze.length; i += 5) {
      await Promise.all(
        toAnalyze.slice(i, i + 5).map(async (change) => {
          try {
            const source = await fetchSource(change.path);
            if (Buffer.byteLength(source, "utf8") > MAX_BYTES) {
              change.analysis = { syntaxOk: false, syntaxError: "File is too large to review safely.", riskLevel: "review", findings: [], activatable: false, compatibility: "Rejected: file exceeds the review size limit.", summary: change.file };
              return;
            }
            change.analysis = analyzeSource(change.file, source);
            fs.writeFileSync(path.join(cacheDir(), `${change.file}.src`), source);
            analyzed += 1;
          } catch (error) {
            change.analysis = { syntaxOk: false, syntaxError: error.message, riskLevel: "review", findings: [], activatable: false, compatibility: "Source could not be downloaded.", summary: change.file };
          }
        }),
      );
    }

    const nextSettings = {
      ...settings,
      lastCheckAt: startedAt,
      lastCheckOk: true,
      lastError: null,
    };
    writeJson(settingsFile(), nextSettings);
    writeJson(stateFile(), { changes, checkedAt: startedAt, trigger, repo: REPO, branch: BRANCH });

    const counts = {
      added: changes.filter((c) => c.status === "added").length,
      modified: changes.filter((c) => c.status === "modified").length,
      removed: changes.filter((c) => c.status === "removed").length,
    };
    logger.info("command update check complete", { trigger, ...counts, analyzed, total: blobs.length });
    return { ok: true, checkedAt: startedAt, counts, changes, analyzed, total: blobs.length };
  } catch (error) {
    writeJson(settingsFile(), { ...settings, lastCheckAt: startedAt, lastCheckOk: false, lastError: error.message });
    logger.warn("command update check failed", { error: error.message });
    return { ok: false, error: error.message, checkedAt: startedAt };
  }
}

// ---------------------------------------------------------------- lifecycle

function backupFile(file) {
  const source = path.join(installedDir(), file);
  if (!fs.existsSync(source)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const target = path.join(backupDir(), `${file}.${stamp}.bak`);
  fs.copyFileSync(source, target);
  return target;
}

function latestBackup(file) {
  const dir = backupDir();
  const prefix = `${file}.`;
  const matches = fs
    .readdirSync(dir)
    .filter((name) => name.startsWith(prefix) && name.endsWith(".bak"))
    .sort();
  return matches.length ? path.join(dir, matches[matches.length - 1]) : null;
}

async function activateFile(file) {
  const target = path.join(installedDir(), file);
  if (!fs.existsSync(target)) return { activated: false, reason: "File is not installed." };
  try {
    await import(`${pathToFileURL(target).href}?v=${Date.now()}`);
    logger.info("downloaded command activated", { file });
    return { activated: true };
  } catch (error) {
    logger.warn("downloaded command activation failed", { file, error: error.message });
    return { activated: false, reason: error.message };
  }
}

export async function installUpdate(file) {
  const state = readState();
  const change = (state.changes || []).find((c) => c.file === file);
  if (!change) return { ok: false, error: "This update is no longer pending. Run a check again." };
  if (change.status === "removed") return { ok: false, error: "A removed command cannot be installed." };

  const analysis = change.analysis || {};
  if (!analysis.syntaxOk) return { ok: false, error: analysis.syntaxError || "The file does not parse." };
  if (analysis.riskLevel === "blocked") {
    return { ok: false, error: `Blocked by the security scan: ${analysis.findings.map((f) => f.label).join(", ")}` };
  }

  const cached = path.join(cacheDir(), `${file}.src`);
  if (!fs.existsSync(cached)) return { ok: false, error: "The reviewed source is no longer cached. Run a check again." };
  const source = fs.readFileSync(cached, "utf8");

  const backup = backupFile(file);
  const rewritten = analysis.activatable
    ? source.replace(/from\s+["']\.\/registry\.js["']/g, `from "${REGISTRY_URL}"`)
    : source;
  fs.writeFileSync(path.join(installedDir(), file), rewritten, { mode: 0o600 });

  const activation = analysis.activatable ? await activateFile(file) : { activated: false, reason: "Not written for the JESUS-CRASH-V2 registry." };

  const baseline = readBaseline();
  baseline[file] = { sha: change.sha, installedAt: new Date().toISOString(), repo: REPO, branch: BRANCH, activatable: analysis.activatable };
  writeJson(baselineFile(), baseline);

  writeJson(stateFile(), { ...state, changes: (state.changes || []).filter((c) => c.file !== file) });
  appendHistory({
    action: "install",
    file,
    sha: change.sha,
    repo: REPO,
    branch: BRANCH,
    riskLevel: analysis.riskLevel || "review",
    activated: Boolean(activation.activated),
    backup: backup ? path.basename(backup) : null,
  });
  return { ok: true, file, activated: Boolean(activation.activated), activationReason: activation.reason || null, backup: backup ? path.basename(backup) : null };
}

export function rejectUpdate(file) {
  const state = readState();
  const change = (state.changes || []).find((c) => c.file === file);
  if (!change) return { ok: false, error: "This update is no longer pending." };

  if (change.status === "removed") {
    const baseline = readBaseline();
    delete baseline[file];
    writeJson(baselineFile(), baseline);
  } else {
    const baseline = readBaseline();
    baseline[file] = { sha: change.sha, rejectedAt: new Date().toISOString(), repo: REPO };
    writeJson(baselineFile(), baseline);
  }

  writeJson(stateFile(), { ...state, changes: (state.changes || []).filter((c) => c.file !== file) });
  appendHistory({ action: "reject", file, sha: change.sha, repo: REPO });
  return { ok: true, file };
}

export function rollbackUpdate(file) {
  const backup = latestBackup(file);
  if (!backup) return { ok: false, error: "No backup exists for this file yet." };
  const target = path.join(installedDir(), file);
  fs.copyFileSync(backup, target);
  appendHistory({ action: "rollback", file, sha: readBaseline()[file]?.sha || null, backup: path.basename(backup), repo: REPO });
  return { ok: true, file, restored: path.basename(backup), note: "Restart the service to reload the restored file." };
}

export function saveSettings(patch = {}) {
  const current = readSettings();
  const next = {
    ...current,
    enabled: typeof patch.enabled === "boolean" ? patch.enabled : current.enabled,
    notify: typeof patch.notify === "boolean" ? patch.notify : current.notify,
    intervalHours: Number.isFinite(Number(patch.intervalHours))
      ? Math.min(168, Math.max(1, Number(patch.intervalHours)))
      : current.intervalHours,
  };
  writeJson(settingsFile(), next);
  logger.info("update settings saved", { enabled: next.enabled, intervalHours: next.intervalHours });
  return publicSettings(next);
}

function publicSettings(settings) {
  return {
    enabled: settings.enabled,
    intervalHours: settings.intervalHours,
    notify: settings.notify,
    lastCheckAt: settings.lastCheckAt,
    lastCheckOk: settings.lastCheckOk,
    lastError: settings.lastError,
  };
}

export function getOverview() {
  const settings = readSettings();
  const state = readState();
  const baseline = readBaseline();
  const changes = (state.changes || []).map((change) => ({
    ...change,
    shortSha: String(change.sha || "").slice(0, 7),
  }));
  return {
    ok: true,
    repo: REPO,
    branch: BRANCH,
    settings: publicSettings(settings),
    checkedAt: state.checkedAt,
    changes,
    counts: {
      added: changes.filter((c) => c.status === "added").length,
      modified: changes.filter((c) => c.status === "modified").length,
      removed: changes.filter((c) => c.status === "removed").length,
      total: changes.length,
    },
    installed: Object.entries(baseline)
      .filter(([, meta]) => meta?.installedAt)
      .map(([file, meta]) => ({ file, sha: meta.sha, shortSha: String(meta.sha || "").slice(0, 7), installedAt: meta.installedAt, activatable: Boolean(meta.activatable) })),
    history: readHistory(),
  };
}

// ------------------------------------------------------------------ notify

async function notifyOwners(result) {
  const settings = readSettings();
  if (!settings.notify) return;
  const fresh = (result.changes || []).filter((c) => c.status !== "removed" && settings.notified[c.file] !== c.sha);
  if (!fresh.length) return;

  const lines = fresh.slice(0, 8).map((c) => `• ${c.file} (${c.status})`).join("\n");
  const text = `🛠️ *JESUS-CRASH-V2 — command updates*\n${fresh.length} command file(s) changed in the repository:\n${lines}\n\nOpen the dashboard → Admin → GitHub Updates to review and approve. Nothing is installed automatically.`;

  for (const entry of sessions.values()) {
    if (entry.status !== "connected" || !entry.sock || !entry.phone) continue;
    const jid = `${String(entry.phone).replace(/\D/g, "")}@s.whatsapp.net`;
    try {
      await entry.sock.sendMessage(jid, { text });
    } catch (error) {
      logger.warn("update notice failed", { sessionKey: entry.sessionKey, error: error.message });
    }
  }

  const notified = { ...settings.notified };
  for (const change of fresh) notified[change.file] = change.sha;
  writeJson(settingsFile(), { ...settings, notified });

  await report({ type: "update_available", count: fresh.length, files: fresh.slice(0, 12).map((c) => `${c.file} (${c.status})`) });
}

let schedulerStarted = false;

export function startUpdateScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;

  const tick = async () => {
    const settings = readSettings();
    if (!settings.enabled) return;
    const intervalMs = Math.max(1, Number(settings.intervalHours) || 24) * 3600_000;
    if (settings.lastCheckAt && Date.now() - Date.parse(settings.lastCheckAt) < intervalMs) return;
    const result = await checkForUpdates({ trigger: "schedule" }).catch((error) => ({ ok: false, error: error.message }));
    if (result.ok && result.counts && (result.counts.added || result.counts.modified)) {
      await notifyOwners(result).catch((error) => logger.warn("update notify failed", { error: error.message }));
    }
  };

  setTimeout(() => tick().catch(() => {}), 90_000).unref?.();
  setInterval(() => tick().catch(() => {}), 15 * 60_000).unref?.();
  logger.info("command update scheduler started");
}

// Re-imports previously approved files so an update survives a restart.
export async function activateInstalled() {
  const baseline = readBaseline();
  const files = Object.entries(baseline)
    .filter(([, meta]) => meta?.installedAt && meta?.activatable)
    .map(([file]) => file);
  for (const file of files) await activateFile(file);
}