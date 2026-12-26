import test from "node:test";
import assert from "node:assert/strict";
import { createMessageCache } from "../src/lib/message-cache.js";

const message = (id, text = id) => ({
  key: { remoteJid: "15550000000@s.whatsapp.net", id },
  message: { conversation: text },
});

test("message cache returns the original message proto by WhatsApp key", () => {
  const cache = createMessageCache();
  const item = message("MSG-1", "hello");
  assert.equal(cache.remember(item), true);
  assert.deepEqual(cache.get(item.key), item.message);
});

test("message cache returns undefined for a cache miss or invalid key", () => {
  const cache = createMessageCache();
  assert.equal(cache.get({ remoteJid: "x@s.whatsapp.net", id: "missing" }), undefined);
  assert.equal(cache.get({ id: "missing" }), undefined);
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

test("message cache evicts the oldest entry at its size limit", () => {
  const cache = createMessageCache({ maxEntries: 2 });
  const first = message("MSG-1");
  const second = message("MSG-2");
  const third = message("MSG-3");
  cache.remember(first);
  cache.remember(second);
  cache.remember(third);
  assert.equal(cache.size, 2);
  assert.equal(cache.get(first.key), undefined);
  assert.deepEqual(cache.get(third.key), third.message);
});
test("message cache distinguishes same-id group messages from different participants", () => {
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
