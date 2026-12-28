export function shouldProcessMessage(msg, isTrackedByBot) {
  const key = msg?.key;
  if (!key?.fromMe) return true;
  if (!key.id || !key.remoteJid) return false;
  return !isTrackedByBot(key.remoteJid, key.id);
}

export function shouldCacheMessageUpsert(type, msg) {
  if (!msg?.key?.remoteJid || !msg?.message) return false;
  // Baileys marks a copy requested from the linked phone with requestId.
  // It must be cached even when its original timestamp is old, but it must
  // never be re-executed as a fresh owner command.
  if (msg.requestId) return true;
  if (type === "notify") return true;
  return type === "append" && msg.key.fromMe === true;
}
