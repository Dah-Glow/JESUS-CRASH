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

// The connected account's own JID. Baileys reports `id` as `number:device@s.whatsapp.net`.
export function ownJid(sock) {
  const id = sock?.user?.id;
  return id ? jidNormalizedUser(id) : null;
}

export async function sendConnectedMessage(sock, entry) {
  const jid = ownJid(sock);
  if (!jid) {
    logger.warn("connected confirmation skipped: own JID unavailable", { sessionKey: entry.sessionKey });
    return false;
  }
  await sock.sendMessage(jid, { text: buildConnectedMessage() });
  logger.info("connected confirmation sent", { sessionKey: entry.sessionKey });
  return true;
}