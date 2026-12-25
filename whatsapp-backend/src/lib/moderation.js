import { getState, saveState } from "./bot-state.js";
import { isGroupAdmin, isStaff, jidDigits } from "./permissions.js";
import { logger } from "./logger.js";

export const MAX_WARNINGS = 3;

// Duplicate events for the same message are dropped here.
const seen = new Map();

function remember(key) {
  if (seen.has(key)) return false;
  seen.set(key, Date.now());
  if (seen.size > 800) {
    const cutoff = Date.now() - 10 * 60_000;
    for (const [id, at] of seen.entries()) if (at < cutoff) seen.delete(id);
  }
  return true;
}

// Case, accents and punctuation must never let a word slip through, but plain
// substring matching would flag innocent words — so punctuation collapses to a
// space and the word must sit between boundaries.
export function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function findBadword(text, badwords) {
  const normalized = normalizeText(text);
  if (!normalized) return null;
  for (const word of badwords || []) {
    const target = normalizeText(word);
    if (!target) continue;
    const pattern = new RegExp(`(?:^|\\s)${target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s|$)`);
    if (pattern.test(normalized)) return word;
  }
  return null;
}

export function warningCount(state, groupJid, jid) {
  return Number(state.warnings?.[groupJid]?.[jid] || 0);
}

export function setWarningCount(state, groupJid, jid, count) {
  state.warnings[groupJid] = { ...(state.warnings[groupJid] || {}) };
  if (count > 0) state.warnings[groupJid][jid] = count;
  else delete state.warnings[groupJid][jid];
  if (!Object.keys(state.warnings[groupJid]).length) delete state.warnings[groupJid];
  return state;
}

export function warnedUsers(state, groupJid) {
  const users = state.warnings?.[groupJid] || {};
  return Object.entries(users).map(([jid, count]) => ({ jid, count: Number(count) }));
}

// Runs on every group message. Returns true when it acted on the message.
export async function enforceBadwords({ sock, msg, entry, from, sender, text }) {
  const state = getState(entry.sessionKey);
  if (!state.automations.antibadword) return false;
  if (!state.badwords.length) return false;
  if (!from?.endsWith("@g.us")) return false;
  if (isStaff(entry, state, sender)) return false;
  if (!remember(`${from}:${sender}:${msg.key?.id || ""}`)) return false;

  const word = findBadword(text, state.badwords);
  if (!word) return false;
  if (await isGroupAdmin(sock, from, sender)) return false;

  const mention = `@${jidDigits(sender)}`;
  const count = warningCount(state, from, sender) + 1;
  setWarningCount(state, from, sender, count);
  saveState(entry.sessionKey, state);

  if (count < MAX_WARNINGS) {
    await sock
      .sendMessage(from, {
        text: `⚠️ *Warning ${count}/${MAX_WARNINGS}*\n\n${mention}, that word is not allowed in this group.`,
        mentions: [sender],
      })
      .catch(() => {});
    return true;
  }

  // Third strike: remove when the bot is allowed to, and say so truthfully.
  try {
    await sock.groupParticipantsUpdate(from, [sender], "remove");
    const fresh = getState(entry.sessionKey);
    setWarningCount(fresh, from, sender, 0);
    saveState(entry.sessionKey, fresh);
    await sock
      .sendMessage(from, {
        text: `🚫 ${mention} was removed after ${MAX_WARNINGS} warnings.\nTheir warnings were reset.`,
        mentions: [sender],
      })
      .catch(() => {});
    logger.info("badword removal", { sessionKey: entry.sessionKey, group: from });
  } catch (error) {
    logger.warn("badword removal failed", { sessionKey: entry.sessionKey, error: error.message });
    await sock
      .sendMessage(from, {
        text: `⚠️ ${mention} reached ${MAX_WARNINGS} warnings, but I could not remove them.\nMake sure the bot is a group admin with *Remove members* permission.`,
        mentions: [sender],
      })
      .catch(() => {});
  }
  return true;
}