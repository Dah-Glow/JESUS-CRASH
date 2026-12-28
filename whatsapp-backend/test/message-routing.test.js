import test from "node:test";
import assert from "node:assert/strict";
import { shouldCacheMessageUpsert, shouldProcessMessage } from "../src/lib/message-routing.js";

const isNotTracked = () => false;

test("processes messages from other users", () => {
  assert.equal(shouldProcessMessage({ key: { fromMe: false, remoteJid: "friend@s.whatsapp.net", id: "incoming" } }, isNotTracked), true);
});

test("processes the owner's own messages in any chat unless the bot sent them", () => {
  const ownerMessage = { key: { fromMe: true, remoteJid: "friend@s.whatsapp.net", id: "owner-command" } };
  const botMessage = { key: { fromMe: true, remoteJid: "friend@s.whatsapp.net", id: "bot-reply" } };

  assert.equal(shouldProcessMessage(ownerMessage, isNotTracked), true);
  assert.equal(shouldProcessMessage(botMessage, (_chatId, messageId) => messageId === "bot-reply"), false);
});

test("rejects malformed owner messages without an id or chat", () => {
  assert.equal(shouldProcessMessage({ key: { fromMe: true, remoteJid: "friend@s.whatsapp.net" } }, isNotTracked), false);
  assert.equal(shouldProcessMessage({ key: { fromMe: true, id: "missing-chat" } }, isNotTracked), false);
});

test("caches Baileys phone retry copies even when the original message is old", () => {
  const retryCopy = {
    requestId: "retry-request-id",
    key: { fromMe: true, remoteJid: "friend@s.whatsapp.net", id: "old-original" },
    message: { conversation: "original message from linked phone" },
    messageTimestamp: 1,
  };
  assert.equal(shouldCacheMessageUpsert("append", retryCopy), true);
});

test("does not cache unrelated append messages or empty upserts", () => {
  assert.equal(shouldCacheMessageUpsert("append", {
    key: { fromMe: false, remoteJid: "friend@s.whatsapp.net", id: "other" },
    message: { conversation: "other" },
  }), false);
  assert.equal(shouldCacheMessageUpsert("notify", {
    key: { fromMe: false, remoteJid: "friend@s.whatsapp.net", id: "notify" },
    message: { conversation: "normal inbound" },
  }), true);
  assert.equal(shouldCacheMessageUpsert("notify", { key: { remoteJid: "friend@s.whatsapp.net" } }), false);
});
