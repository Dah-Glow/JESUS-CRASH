import fs from "node:fs";
import path from "node:path";
import { config } from "../config.js";
import { ensureDir } from "../store.js";
import { logger } from "./logger.js";

// Per-session bot state: automations, moderation lists, permissions, tracked
// messages. One file per session key, so no two customers ever share settings.
const MAX_SENT_PER_CHAT = 120;
const MAX_STATUS_SEEN = 200;
const MAX_AUDIT = 200;

const DEFAULTS = {
  automations: {
    autotyping: false,
    autoread: false,
    autostatus: false,
    autostatusReact: false,
    antibadword: false,
    privateMode: false,
    autoReact: true,
    autoReactDms: true,
    autoReactGroups: true,
    antiCall: true,
  },
  badwords: [],
  warnings: {},
  sudo: [],
  allowed: [],
  pending: {},
  sent: {},
  statusSeen: [],
  audit: [],
};

const cache = new Map();

const stateDir = () => ensureDir(path.join(config.dataDir, "state"));
const stateFile = (key) => path.join(stateDir(), `${key}.json`);

const clone = (value) => JSON.parse(JSON.stringify(value));

function normalize(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const state = { ...clone(DEFAULTS), ...source };
  state.automations = { ...DEFAULTS.automations, ...(source.automations || {}) };
  for (const key of ["badwords", "sudo", "allowed", "statusSeen", "audit"]) {
    if (!Array.isArray(state[key])) state[key] = [];
  }
  for (const key of ["warnings", "pending", "sent"]) {
    if (!state[key] || typeof state[key] !== "object") state[key] = {};
  }
  return state;
}

export function getState(sessionKey) {
  if (!sessionKey) return normalize(null);
  if (cache.has(sessionKey)) return cache.get(sessionKey);
  let state = normalize(null);
  try {
    if (fs.existsSync(stateFile(sessionKey))) {
      state = normalize(JSON.parse(fs.readFileSync(stateFile(sessionKey), "utf8")));
    }
  } catch (error) {
    logger.warn("bot state unreadable", { sessionKey, error: error.message });
  }
  cache.set(sessionKey, state);
  return state;
}

export function saveState(sessionKey, state) {
  const next = normalize(state);
  cache.set(sessionKey, next);
  try {
    fs.writeFileSync(stateFile(sessionKey), JSON.stringify(next, null, 2));
  } catch (error) {
    logger.warn("bot state persist failed", { sessionKey, error: error.message });
  }
  return next;
}

export function patchState(sessionKey, patch = {}) {
  const state = getState(sessionKey);
  const next = { ...state, ...patch };
  if (patch.automations) next.automations = { ...state.automations, ...patch.automations };
  return saveState(sessionKey, next);
}

export function audit(sessionKey, entry) {
  const state = getState(sessionKey);
  state.audit = [...state.audit, { at: new Date().toISOString(), ...entry }].slice(-MAX_AUDIT);
  return saveState(sessionKey, state);
}

// Message ids the bot sent, per chat, so `.clearall` can revoke its own output.
export function trackSent(sessionKey, chatId, key) {
  if (!chatId || !key?.id) return;
  const state = getState(sessionKey);
  const list = state.sent[chatId] || [];
  list.push({ id: key.id, at: Date.now() });
  state.sent[chatId] = list.slice(-MAX_SENT_PER_CHAT);
  saveState(sessionKey, state);
}

export function trackedMessages(sessionKey, chatId, limit) {
  const state = getState(sessionKey);
  return (state.sent[chatId] || []).slice(-limit);
}

export function forgetMessages(sessionKey, chatId, ids) {
  const state = getState(sessionKey);
  const remove = new Set(ids);
  state.sent[chatId] = (state.sent[chatId] || []).filter((m) => !remove.has(m.id));
  saveState(sessionKey, state);
}

export function isTracked(sessionKey, chatId, id) {
  return (getState(sessionKey).sent[chatId] || []).some((m) => m.id === id);
}

// Statuses are reacted to at most once.
export function rememberStatus(sessionKey, id) {
  const state = getState(sessionKey);
  if (state.statusSeen.includes(id)) return false;
  state.statusSeen = [...state.statusSeen, id].slice(-MAX_STATUS_SEEN);
  saveState(sessionKey, state);
  return true;
}

export function publicState(sessionKey) {
  const state = getState(sessionKey);
  return {
    automations: state.automations,
    badwords: state.badwords,
    sudo: state.sudo,
    allowed: state.allowed,
    warnings: Object.entries(state.warnings).map(([group, users]) => ({
      group,
      users: Object.entries(users || {}).map(([jid, count]) => ({ jid, count })),
    })),
    pending: Object.keys(state.pending),
    tracked: Object.values(state.sent).reduce((sum, list) => sum + (list?.length || 0), 0),
    audit: state.audit.slice(-30).reverse(),
  };
}

// The dashboard writes the same shape it reads. Lists replace wholesale; an
// unknown automation key is ignored so a typo can never create a setting.
export function applyDashboardPatch(sessionKey, body = {}) {
  const patch = {};

  if (body.automations && typeof body.automations === "object") {
    patch.automations = {};
    for (const key of Object.keys(DEFAULTS.automations)) {
      if (typeof body.automations[key] === "boolean") patch.automations[key] = body.automations[key];
    }
  }

  const cleanList = (value, max, lower = false) => {
    if (!Array.isArray(value)) return null;
    return value
      .map((item) => String(item || "").trim())
      .filter(Boolean)
      .map((item) => (lower ? item.toLowerCase() : item))
      .slice(0, max);
  };

  const badwords = cleanList(body.badwords, 200, true);
  if (badwords) patch.badwords = badwords;
  const sudo = cleanList(body.sudo, 50);
  if (sudo) patch.sudo = sudo;
  const allowed = cleanList(body.allowed, 200);
  if (allowed) patch.allowed = allowed;
  if (body.clearWarnings === true) patch.warnings = {};

  patchState(sessionKey, patch);
  logger.info("bot settings updated from dashboard", { sessionKey, keys: Object.keys(patch) });
  return publicState(sessionKey);
}