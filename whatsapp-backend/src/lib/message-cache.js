const DEFAULT_TTL_MS = 12 * 60 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 600;

function cacheKey(key) {
  if (!key?.remoteJid || !key?.id) return null;
  const participant = key.participant || "";
  return `${key.remoteJid}::${key.fromMe ? "me" : "them"}::${participant}::${key.id}`;
}

/**
 * Bounded, per-session cache used by Baileys getMessage retries.
 * Message bodies stay in memory only; never log or persist decrypted content.
 */
export function createMessageCache({
  ttlMs = DEFAULT_TTL_MS,
  maxEntries = DEFAULT_MAX_ENTRIES,
  now = () => Date.now(),
} = {}) {
  const entries = new Map();

  function prune() {
    const time = now();
    for (const [id, item] of entries) {
      if (time - item.savedAt > ttlMs) entries.delete(id);
    }
    while (entries.size > maxEntries) {
      entries.delete(entries.keys().next().value);
    }
  }

  return {
    remember(message) {
      const id = cacheKey(message?.key);
      if (!id || !message?.message || typeof message.message !== "object") return false;
      prune();
      entries.delete(id);
      entries.set(id, { message: message.message, savedAt: now() });
      prune();
      return true;
    },
    get(key) {
      const id = cacheKey(key);
      if (!id) return undefined;
      const item = entries.get(id);
      if (!item) return undefined;
      if (now() - item.savedAt > ttlMs) {
        entries.delete(id);
        return undefined;
      }
      // Refresh insertion order for a small LRU effect.
      entries.delete(id);
      entries.set(id, item);
      return item.message;
    },
    get size() {
      prune();
      return entries.size;
    },
    clear() {
      entries.clear();
    },
  };
}
