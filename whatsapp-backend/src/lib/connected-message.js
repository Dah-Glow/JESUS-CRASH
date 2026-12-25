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

// `sock.user` can still be empty for a moment after "open" fires, so poll for
// it briefly instead of silently skipping the message.
export async function resolveConnectedJid(sock, entry, timeoutMs = 10_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const jid = ownJid(sock);
    if (jid) return { jid, source: "socket" };
    await wait(400);
  }
  const phone = String(entry?.phone || "").replace(/\D/g, "");
  if (phone) return { jid: `${phone}@s.whatsapp.net`, source: "session-phone" };
  return { jid: null, source: "none" };
}

// Throws on failure so the caller can log the exact error and retry later.
export async function deliverConnectedMessage(sock, entry, attempt = 1) {
  const { jid, source } = await resolveConnectedJid(sock, entry);
  if (!jid) {
    logger.warn("connection confirmation skipped: connected JID not available", {
      sessionKey: entry.sessionKey,
    });
    return false;
  }

  logger.info("connected account JID detected", { sessionKey: entry.sessionKey, jid, source });

  // WhatsApp answers `bad-request` when a message arrives before the socket has
  // finished its post-pairing app-state sync. Announcing presence first makes the
  // server treat the send as a normal session message.
  await sock.sendPresenceUpdate("available", jid).catch(() => {});

  logger.info("connection confirmation sending started", { sessionKey: entry.sessionKey, jid, attempt });
  await sock.sendMessage(jid, { text: buildConnectedMessage() });
  logger.info("connection confirmation sent", { sessionKey: entry.sessionKey, jid, attempt });
  return true;
}