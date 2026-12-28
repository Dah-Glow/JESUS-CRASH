import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, chmod, writeFile } from "node:fs/promises";
import path from "node:path";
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

// PN/LID alternates are trusted only when Baileys supplied them on the same
// message key. Keep remote chat, sender, message ID and fromMe in every alias.
function cacheKeys(key) {
  if (!key?.id || typeof key.fromMe !== "boolean") return [];
  const variants = [
    keyVariant(key.remoteJid, key.participant, key),
    ...(key.participantAlt
      ? [keyVariant(key.remoteJid, key.participantAlt, key)]
      : []),
    ...(key.remoteJidAlt
      ? [keyVariant(key.remoteJidAlt, key.participantAlt || key.participant, key)]
      : []),
  ];
  return [...new Set(variants.filter(Boolean))];
}

function keyHash(primaryKey) {
  return createHash("sha256").update(primaryKey).digest("hex");
}

/**
 * Bounded message-protobuf cache for Baileys getMessage.
 *
 * Stores protobuf bytes, not JSON-serialized WAMessage objects. Optional
 * storageDir makes recent originals survive Render restarts on the session
 * persistent disk. Files are private (0700 directory / 0600 files), bounded
 * by age and count, and never logged.
 */
export function createMessageCache({
  ttlMs = DEFAULT_TTL_MS,
  maxEntries = DEFAULT_MAX_ENTRIES,
  now = () => Date.now(),
  storageDir = null,
} = {}) {
  const entries = new Map();
  const aliases = new Map();
  let writeQueue = Promise.resolve();

  function queueDisk(task) {
    const result = writeQueue.then(task, task);
    writeQueue = result.catch(() => {});
    return result;
  }

  function filePath(primaryKey) {
    return storageDir ? path.join(storageDir, `${keyHash(primaryKey)}.json`) : null;
  }

  function removeEntry(primaryKey) {
    const item = entries.get(primaryKey);
    if (!item) return;
    entries.delete(primaryKey);
    for (const alias of item.keys) {
      if (aliases.get(alias) === primaryKey) aliases.delete(alias);
    }
    if (item.fileName && storageDir) {
      void queueDisk(() => rm(path.join(storageDir, item.fileName), { force: true }));
    }
  }

  function insertEntry(primaryKey, item) {
    // The same message may be observed first under a PN JID and later under a
    // LID JID. If a trusted alternate alias overlaps, prefer the newest proto.
    for (const alias of item.keys) {
      const previousPrimary = aliases.get(alias);
      if (previousPrimary && previousPrimary !== primaryKey) removeEntry(previousPrimary);
    }
    removeEntry(primaryKey);
    entries.set(primaryKey, item);
    for (const alias of item.keys) aliases.set(alias, primaryKey);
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

  async function loadFromDisk() {
    if (!storageDir) return;
    await mkdir(storageDir, { recursive: true, mode: 0o700 });
    await chmod(storageDir, 0o700).catch(() => {});
    const files = await readdir(storageDir).catch(() => []);
    const loaded = [];

    for (const fileName of files) {
      if (!/^[a-f0-9]{64}\.json$/.test(fileName)) continue;
      try {
        const raw = await readFile(path.join(storageDir, fileName), "utf8");
        const record = JSON.parse(raw);
        const keys = cacheKeys(record.key);
        const savedAt = Number(record.savedAt);
        const encoded = Buffer.from(String(record.encoded || ""), "base64");
        if (!keys.length || !Number.isFinite(savedAt) || !encoded.length) {
          await rm(path.join(storageDir, fileName), { force: true });
          continue;
        }
        if (now() - savedAt > ttlMs) {
          await rm(path.join(storageDir, fileName), { force: true });
          continue;
        }
        // Validate the bytes before making them available to getMessage.
        proto.Message.decode(encoded);
        loaded.push({
          primaryKey: keys[0],
          item: { keys, encoded, savedAt, fileName },
        });
      } catch {
        // Ignore and remove truncated or invalid cache records, never auth state.
        await rm(path.join(storageDir, fileName), { force: true }).catch(() => {});
      }
    }

    loaded.sort((a, b) => a.item.savedAt - b.item.savedAt);
    for (const { primaryKey, item } of loaded) insertEntry(primaryKey, item);
    prune();
  }

  const ready = loadFromDisk();

  return {
    ready,
    async remember(message) {
      await ready;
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
      const item = { keys, encoded, savedAt: now(), fileName: filePath(primaryKey) ? path.basename(filePath(primaryKey)) : null };
      insertEntry(primaryKey, item);
      prune();

      if (storageDir) {
        await queueDisk(async () => {
          await mkdir(storageDir, { recursive: true, mode: 0o700 });
          await chmod(storageDir, 0o700).catch(() => {});
          const destination = filePath(primaryKey);
          const temporary = path.join(storageDir, `.${path.basename(destination)}.${randomUUID()}.tmp`);
          const record = JSON.stringify({
            key: message.key,
            savedAt: item.savedAt,
            encoded: encoded.toString("base64"),
          });
          try {
            await writeFile(temporary, record, { encoding: "utf8", mode: 0o600 });
            await rename(temporary, destination);
          } catch (error) {
            await rm(temporary, { force: true }).catch(() => {});
            throw error;
          }
        });
      }
      return true;
    },
    async get(key) {
      await ready;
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
    async flush() {
      await ready;
      await writeQueue;
    },
    async clear() {
      await ready;
      const files = [...entries.values()].map((item) => item.fileName).filter(Boolean);
      entries.clear();
      aliases.clear();
      await queueDisk(async () => {
        if (!storageDir) return;
        await Promise.all(files.map((file) => rm(path.join(storageDir, file), { force: true })));
      });
    },
    get size() {
      prune();
      return entries.size;
    },
  };
}

/**
 * Add only PN/LID alternates returned by this session's Baileys mapping store.
 * These are lookup aliases, not a JID rewrite: the original key and direction
 * remain unchanged, and the cache still checks chat, sender, id and fromMe.
 */
export async function resolveMessageKeyAliases(key, lidMapping) {
  const variants = [{ ...key }];
  if (!key || !lidMapping) return variants;

  const fields = [
    ["remoteJid", "remoteJidAlt"],
    ["participant", "participantAlt"],
  ];

  for (const [sourceField, alternateField] of fields) {
    const address = key[sourceField];
    if (typeof address !== "string" || !address || key[alternateField]) continue;

    let mapped = null;
    try {
      if (address.endsWith("@lid") && typeof lidMapping.getPNForLID === "function") {
        mapped = await lidMapping.getPNForLID(address);
      } else if (
        address.endsWith("@s.whatsapp.net") &&
        typeof lidMapping.getLIDForPN === "function"
      ) {
        mapped = await lidMapping.getLIDForPN(address);
      }
    } catch {
      mapped = null;
    }

    if (typeof mapped === "string" && mapped && mapped !== address) {
      variants.push({ ...key, [alternateField]: mapped });
    }
  }

  return variants;
}
