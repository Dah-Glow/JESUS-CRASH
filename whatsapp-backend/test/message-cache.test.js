import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createMessageCache, resolveMessageKeyAliases } from "../src/lib/message-cache.js";

function comparable(value) {
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (Array.isArray(value)) return value.map(comparable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, comparable(item)]));
  }
  return value;
}

function assertMessage(actual, expected) {
  assert.deepEqual(comparable(actual), comparable(expected));
}

const message = (id, text = id, fromMe = false) => ({
  key: { remoteJid: "15550000000@s.whatsapp.net", id, fromMe },
  message: { conversation: text },
});

test("message cache returns a decoded copy of the original protobuf by exact WhatsApp key", async () => {
  const cache = createMessageCache();
  const item = message("MSG-1", "hello");
  assert.equal(await cache.remember(item), true);
  const restored = await cache.get(item.key);
  assertMessage(restored, item.message);
  assert.notEqual(restored, item.message);
});

test("message cache returns undefined for a cache miss or malformed key", async () => {
  const cache = createMessageCache();
  assert.equal(await cache.get({ remoteJid: "x@s.whatsapp.net", id: "missing", fromMe: false }), undefined);
  assert.equal(await cache.get({ id: "missing", fromMe: false }), undefined);
  assert.equal(await cache.get({ remoteJid: "x@s.whatsapp.net", id: "missing" }), undefined);
});

test("message cache distinguishes messages with the same ID by fromMe", async () => {
  const cache = createMessageCache();
  const incoming = message("SHARED-ID", "incoming", false);
  const outgoing = message("SHARED-ID", "outgoing", true);
  await cache.remember(incoming);
  await cache.remember(outgoing);
  assertMessage(await cache.get(incoming.key), incoming.message);
  assertMessage(await cache.get(outgoing.key), outgoing.message);
});

test("message cache expires old message bodies", async () => {
  let time = 1000;
  const cache = createMessageCache({ ttlMs: 50, now: () => time });
  const item = message("MSG-2");
  await cache.remember(item);
  time += 51;
  assert.equal(await cache.get(item.key), undefined);
  assert.equal(cache.size, 0);
});

test("message cache evicts the least-recently-used entry at its size limit", async () => {
  const cache = createMessageCache({ maxEntries: 2 });
  const first = message("MSG-1");
  const second = message("MSG-2");
  const third = message("MSG-3");
  await cache.remember(first);
  await cache.remember(second);
  assertMessage(await cache.get(first.key), first.message);
  await cache.remember(third);
  assert.equal(cache.size, 2);
  assertMessage(await cache.get(first.key), first.message);
  assert.equal(await cache.get(second.key), undefined);
  assertMessage(await cache.get(third.key), third.message);
});

test("message cache distinguishes same-ID group messages from different participants", async () => {
  const cache = createMessageCache();
  const first = {
    key: { remoteJid: "12345@g.us", participant: "111@s.whatsapp.net", fromMe: false, id: "COLLISION" },
    message: { conversation: "from first sender" },
  };
  const second = {
    key: { remoteJid: "12345@g.us", participant: "222@s.whatsapp.net", fromMe: false, id: "COLLISION" },
    message: { conversation: "from second sender" },
  };
  await cache.remember(first);
  await cache.remember(second);
  assertMessage(await cache.get(first.key), first.message);
  assertMessage(await cache.get(second.key), second.message);
});

test("message cache resolves PN/LID alternate JIDs for a direct chat", async () => {
  const cache = createMessageCache();
  const original = {
    key: {
      remoteJid: "123456@lid",
      remoteJidAlt: "15551234567@s.whatsapp.net",
      fromMe: false,
      id: "LID-DM",
    },
    message: { conversation: "LID direct message" },
  };
  await cache.remember(original);
  assertMessage(await cache.get({
    remoteJid: "15551234567@s.whatsapp.net",
    fromMe: false,
    id: "LID-DM",
  }), original.message);
});

test("message cache resolves participantAlt for a group message without mixing senders", async () => {
  const cache = createMessageCache();
  const original = {
    key: {
      remoteJid: "12345@g.us",
      participant: "123456@lid",
      participantAlt: "15551234567@s.whatsapp.net",
      fromMe: false,
      id: "LID-GROUP",
    },
    message: { conversation: "group content" },
  };
  await cache.remember(original);
  assertMessage(await cache.get({
    remoteJid: "12345@g.us",
    participant: "15551234567@s.whatsapp.net",
    fromMe: false,
    id: "LID-GROUP",
  }), original.message);
  assert.equal(await cache.get({
    remoteJid: "12345@g.us",
    participant: "19999999999@s.whatsapp.net",
    fromMe: false,
    id: "LID-GROUP",
  }), undefined);
});

test("message cache restores recent protobuf messages after a process restart", async () => {
  const storageDir = await fs.mkdtemp(path.join(os.tmpdir(), "jesus-crash-message-cache-"));
  try {
    const item = {
      key: {
        remoteJid: "123456@lid",
        remoteJidAlt: "15551234567@s.whatsapp.net",
        fromMe: false,
        id: "PERSISTED",
      },
      message: {
        conversation: "message secret lookup survives restart",
        messageContextInfo: { messageSecret: Buffer.alloc(32, 7) },
      },
    };
    const firstProcessCache = createMessageCache({ storageDir });
    await firstProcessCache.remember(item);
    await firstProcessCache.flush();

    const restartedCache = createMessageCache({ storageDir });
    const restored = await restartedCache.get({
      remoteJid: "15551234567@s.whatsapp.net",
      fromMe: false,
      id: "PERSISTED",
    });
    assert.equal(restored.conversation, item.message.conversation);
    assert.deepEqual(Buffer.from(restored.messageContextInfo.messageSecret), item.message.messageContextInfo.messageSecret);
  } finally {
    await fs.rm(storageDir, { recursive: true, force: true });
  }
});

test("uses the session's Baileys mapping to add a PN alternate to a LID lookup", async () => {
  const key = {
    remoteJid: "123456@lid",
    id: "MAPPED-LID",
    fromMe: false,
  };
  const aliases = await resolveMessageKeyAliases(key, {
    getPNForLID: async (lid) => lid === "123456@lid" ? "15551234567@s.whatsapp.net" : null,
  });
  assert.equal(aliases.length, 2);
  assert.equal(aliases[0].remoteJid, "123456@lid");
  assert.equal(aliases[1].remoteJid, "123456@lid");
  assert.equal(aliases[1].remoteJidAlt, "15551234567@s.whatsapp.net");
});

test("uses the session's Baileys mapping to add the LID alternate for a group participant", async () => {
  const key = {
    remoteJid: "12345@g.us",
    participant: "15551234567@s.whatsapp.net",
    id: "MAPPED-GROUP",
    fromMe: false,
  };
  const aliases = await resolveMessageKeyAliases(key, {
    getLIDForPN: async (pn) => pn === "15551234567@s.whatsapp.net" ? "123456@lid" : null,
  });
  assert.equal(aliases.length, 2);
  assert.equal(aliases[1].participantAlt, "123456@lid");
  assert.equal(aliases[1].remoteJid, "12345@g.us");
});
