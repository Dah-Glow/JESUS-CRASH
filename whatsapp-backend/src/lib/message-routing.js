export function shouldProcessMessage(msg, isTrackedByBot) {
  const key = msg?.key;
  if (!key?.fromMe) return true;
  if (!key.id || !key.remoteJid) return false;
  return !isTrackedByBot(key.remoteJid, key.id);
}

export function shouldCacheMessageUpsert(type, msg) {
  if (!msg?.key?.remoteJid || !msg?.message || typeof msg.message !== "object") return false;
  // Both notify and append can contain real chat messages. Do not infer the
  // sender's WhatsApp app (Messenger vs Business) from the upsert type.
  // Retry copies are cached before the caller's requestId guard.
  return type === "notify" || type === "append" || Boolean(msg.requestId);
}
