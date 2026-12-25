export function shouldProcessMessage(msg, isTrackedByBot) {
  const key = msg?.key;
  if (!key?.fromMe) return true;
  if (!key.id || !key.remoteJid) return false;
  return !isTrackedByBot(key.remoteJid, key.id);
}
