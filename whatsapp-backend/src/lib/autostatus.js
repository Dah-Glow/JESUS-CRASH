import { getState, rememberStatus } from "./bot-state.js";
import { logger } from "./logger.js";

// Statuses the linked account is allowed to see. Nothing here bypasses privacy:
// if WhatsApp does not deliver the status to this session, it is never touched.
export async function handleStatus(sock, msg, entry) {
  const state = getState(entry.sessionKey);
  if (!state.automations.autostatus) return;

  const id = msg.key?.id;
  if (!id) return;
  if (!rememberStatus(entry.sessionKey, id)) return;

  const author = msg.key.participant || msg.key.remoteJid;

  try {
    await sock.readMessages([{ remoteJid: "status@broadcast", id, participant: author }]);
  } catch (error) {
    logger.warn("status view failed", { sessionKey: entry.sessionKey, error: error.message });
    return;
  }

  if (!state.automations.autostatusReact) return;

  try {
    await sock.sendMessage(
      "status@broadcast",
      { react: { text: "❤️", key: msg.key } },
      { statusJidList: [author] },
    );
  } catch (error) {
    logger.warn("status reaction failed", { sessionKey: entry.sessionKey, error: error.message });
  }
}