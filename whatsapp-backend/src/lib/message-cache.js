import { proto } from "@whiskeysockets/baileys";

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 1000;

function keyVariant(remoteJid, participant, key) {
  if (!remoteJid || !key?.id || typeof key.fromMe !== "boolean") return null;
  return JSON.stringify([
    String(remoteJid),
    String(participant || ""),
    String(key.id),
    key.fromMe,
  ]);
}

// PN/LID alternates are treated as alternate addresses for the same message.
// Keep sender identity and fromMe in every variant to avoid cross-chat matches.
function cacheKeys(key) {
  if (!key?.id || typeof key.fromMe !== "boolean") return [];
  const variants = [
    keyVariant(key.remoteJid, key.participant, key),
    keyVariant(key.remoteJid, key.participantAlt, key),
    keyVariant(key.remoteJidAlt, key.participantAlt || key.participant, key),
  ];
  return [...new Set(variants.filter(Boolean))];
}

/**
 * Bounded in-memory message store for Baileys getMessage fallback.
 * Store protobuf bytes rather than mutable JS objects or JSON. Never persist
 * message bodies to logs. Baileys 7.2+ persists message-secret entries in the
 * auth key store; this cache is the message-proto fallback for retry/poll lookups.
 */
export function createMessageCache({
  ttlMs = DEFAULT_TTL_MS,
  maxEntries = DEFAULT_MAX_ENTRIES,
  now = () => Date.now(),
} = {}) {
  const entries = new Map();
  const aliases = new Map();

  function removeEntry(primaryKey) {
    const item = entries.get(primaryKey);
    if (!item) return;
    entries.delete(primaryKey);
    for (const alias of item.keys) {
      if (aliases.get(alias) === primaryKey) aliases.delete(alias);
    }
  }

  function prune() {
    const time = now();
    for (const [id, item] of entries) {
      if (time - item.savedAt > ttlMs) removeEntry(id);
    }
    while (entries.size > maxEntries) {
      removeEntry(entries.keys().next().value);
    }
  }

  return {
    remember(message) {
      const keys = cacheKeys(message?.key);
      if (!keys.length || !message?.message || typeof message.message !== "object") return false;

      let encoded;
      try {
        encoded = Buffer.from(proto.Message.encode(message.message).finish());
      } catch {
        return false;
      }
      if (!encoded.length) return false;

      prune();
      const primaryKey = keys[0];
      // Clear stale aliases belonging to an earlier version of this same message.
      removeEntry(primaryKey);
      const item = { keys, encoded, savedAt: now() };
      entries.set(primaryKey, item);
      for (const alias of keys) aliases.set(alias, primaryKey);
      prune();
      return true;
    },
    get(key) {
      const candidates = cacheKeys(key);
      if (!candidates.length) return undefined;
      prune();

      for (const candidate of candidates) {
        const primaryKey = aliases.get(candidate);
        if (!primaryKey) continue;
        const item = entries.get(primaryKey);
        if (!item || now() - item.savedAt > ttlMs) {
          removeEntry(primaryKey);
          continue;
        }
        // Refresh insertion order for bounded LRU behavior.
        entries.delete(primaryKey);
        entries.set(primaryKey, item);
        try {
          return proto.Message.decode(item.encoded);
        } catch {
          removeEntry(primaryKey);
          return undefined;
        }
      }
      return undefined;
    },
    get size() {
      prune();
      return entries.size;
    },
    clear() {
      entries.clear();
      aliases.clear();
    },
  };
}
