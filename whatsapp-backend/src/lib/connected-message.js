import { jidNormalizedUser } from "@whiskeysockets/baileys";
import { logger } from "./logger.js";

export const APP_NAME = "JESUS-CRASH-V2";

function formatWhen(date) {
  return `${new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date)} UTC`;
}

// Sent to the freshly linked account itself, never to other chats.
export function buildConnectedMessage(date = new Date()) {
  return [
    `🤖 *${APP_NAME}*`,
    "",
    "✅ *WhatsApp Connected Successfully!*",
    "",
    "Your WhatsApp account has been linked successfully.",
    "",
    `📅 *Connected:* ${formatWhen(date)}`,
    "🟢 *Status:* Online",
    "🔐 *Session:* Securely saved",
    "",
    "Your bot is now active and will answer supported commands in this chat.",
    "",
    "_Security reminder: never share your session credentials or link codes with anyone._",
    "",
    `Thank you for using ${APP_NAME}!`,
  ].join("\n");
}

// Baileys reports `user.id` as `number:device@s.whatsapp.net`.
export function ownJid(sock) {
  const id = sock?.user?.id;
  if (!id) return null;
  try {
    return jidNormalizedUser(id);
  } catch {
    return null;
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A socket that reported "open" is not always able to send yet: the websocket
// and the linked identity must both be up, otherwise WhatsApp answers the
// stanza with `bad-request`.
async function waitUntilSendable(sock, timeoutMs = 15_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (sock?.ws?.readyState === 1 && sock?.user?.id) return true;
    await wait(500);
  }
  return false;
}

// The account this session is linked to — the only chat that is guaranteed to
// exist. The address form matters, so every form the socket exposes is tried:
// a LID-migrated account rejects its own phone-number jid, and a raw `user.id`
// carries the device suffix.
export function selfJidCandidates(sock, entry) {
  const candidates = [];
  const push = (jid, label) => {
    const value = String(jid || "").trim();
    if (!value.includes("@")) return;
    if (candidates.some((candidate) => candidate.jid === value)) return;
    candidates.push({ jid: value, label });
  };

  push(ownJid(sock), "socket user.id");
  push(sock?.user?.lid, "socket user.lid");
  push(sock?.user?.id, "socket user.id raw");
  const phone = String(entry?.phone || "").replace(/\D/g, "");
  if (phone) push(`${phone}@s.whatsapp.net`, "session phone");

  return candidates;
}

// Throws the last failure so the caller can log it and retry later.
export async function deliverConnectedMessage(sock, entry, attempt = 1) {
  if (!(await waitUntilSendable(sock))) {
    logger.warn("connection confirmation waited for a sendable socket and gave up", {
      sessionKey: entry.sessionKey,
      readyState: sock?.ws?.readyState ?? null,
    });
  }

  const candidates = selfJidCandidates(sock, entry);
  if (!candidates.length) {
    logger.warn("connection confirmation skipped: connected JID not available", {
      sessionKey: entry.sessionKey,
      user: sock?.user || null,
    });
    return false;
  }

  let lastError = null;
  for (const { jid, label } of candidates) {
    logger.info("connected account JID detected", { sessionKey: entry.sessionKey, jid, source: label });
    logger.info("connection confirmation sending started", { sessionKey: entry.sessionKey, jid, attempt });
    try {
      await sock.sendMessage(jid, { text: buildConnectedMessage() });
      logger.info("connection confirmation sent", { sessionKey: entry.sessionKey, jid, source: label, attempt });
      return true;
    } catch (error) {
      lastError = error;
      logger.error("connection confirmation address rejected", {
        sessionKey: entry.sessionKey,
        jid,
        source: label,
        attempt,
        error: error.message,
        detail: String(error?.output?.payload?.message || "").slice(0, 200),
        user: sock?.user || null,
      });
    }
  }

  throw lastError;
}