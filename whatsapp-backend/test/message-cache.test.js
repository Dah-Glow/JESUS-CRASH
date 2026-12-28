import test from "node:test";
import assert from "node:assert/strict";
import { createMessageCache } from "../src/lib/message-cache.js";

const message = (id, text = id, fromMe = false) => ({
  key: { remoteJid: "15550000000@s.whatsapp.net", id, fromMe },
  message: { conversation: text },
});

test("message cache returns a decoded copy of the original protobuf by exact WhatsApp key", () => {
  const cache = createMessageCache();
  const item = message("MSG-1", "hello");
  assert.equal(cache.remember(item), true);
  const restored = cache.get(item.key);
  assert.deepEqual(restored, item.message);
  assert.notEqual(restored, item.message);
});

test("message cache returns undefined for a cache miss or malformed key", () => {
  const cache = createMessageCache();
  assert.equal(cache.get({ remoteJid: "x@s.whatsapp.net", id: "missing", fromMe: false }), undefined);
  assert.equal(cache.get({ id: "missing", fromMe: false }), undefined);
  assert.equal(cache.get({ remoteJid: "x@s.whatsapp.net", id: "missing" }), undefined);
});

test("message cache distinguishes messages with the same ID by fromMe", () => {
  const cache = createMessageCache();
  const incoming = message("SHARED-ID", "incoming", false);
  const outgoing = message("SHARED-ID", "outgoing", true);
  cache.remember(incoming);
  cache.remember(outgoing);
  assert.deepEqual(cache.get(incoming.key), incoming.message);
  assert.deepEqual(cache.get(outgoing.key), outgoing.message);
});

test("message cache expires old message bodies", () => {
  let time = 1000;
  const cache = createMessageCache({ ttlMs: 50, now: () => time });
  const item = message("MSG-2");
  cache.remember(item);
  time += 51;
  assert.equal(cache.get(item.key), undefined);
  assert.equal(cache.size, 0);
});

test("message cache evicts the least-recently-used entry at its size limit", () => {
  const cache = createMessageCache({ maxEntries: 2 });
  const first = message("MSG-1");
  const second = message("MSG-2");
  const third = message("MSG-3");
  cache.remember(first);
  cache.remember(second);
  assert.deepEqual(cache.get(first.key), first.message);
  cache.remember(third);
  assert.equal(cache.size, 2);
  assert.deepEqual(cache.get(first.key), first.message);
  assert.equal(cache.get(second.key), undefined);
  assert.deepEqual(cache.get(third.key), third.message);
});

test("message cache distinguishes same-ID group messages from different participants", () => {
  const cache = createMessageCache();
  const first = {
    key: { remoteJid: "12345@g.us", participant: "111@s.whatsapp.net", fromMe: false, id: "COLLISION" },
    message: { conversation: "from first sender" },
  };
  const second = {
    key: { remoteJid: "12345@g.us", participant: "222@s.whatsapp.net", fromMe: false, id: "COLLISION" },
    message: { conversation: "from second sender" },
  };
  cache.remember(first);
  cache.remember(second);
  assert.deepEqual(cache.get(first.key), first.message);
  assert.deepEqual(cache.get(second.key), second.message);
});

test("message cache resolves PN/LID alternate JIDs for a direct chat", () => {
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
  cache.remember(original);
  assert.deepEqual(cache.get({
    remoteJid: "15551234567@s.whatsapp.net",
    fromMe: false,
    id: "LID-DM",
  }), original.message);
});

test("message cache resolves participantAlt for a group message without mixing senders", () => {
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
  cache.remember(original);
  assert.deepEqual(cache.get({
    remoteJid: "12345@g.us",
    participant: "15551234567@s.whatsapp.net",
    fromMe: false,
    id: "LID-GROUP",
  }), original.message);
  assert.equal(cache.get({
    remoteJid: "12345@g.us",
    participant: "19999999999@s.whatsapp.net",
    fromMe: false,
    id: "LID-GROUP",
  }), undefined);
});
