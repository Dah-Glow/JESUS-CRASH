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

test("accepts inbound append messages from PN and LID chats", () => {
  assert.equal(shouldCacheMessageUpsert("append", {
    key: { fromMe: false, remoteJid: "friend@s.whatsapp.net", id: "messenger-append" },
    message: { conversation: "incoming from Messenger" },
  }), true);
  assert.equal(shouldCacheMessageUpsert("append", {
    key: { fromMe: false, remoteJid: "123456789@lid", remoteJidAlt: "15550003333@s.whatsapp.net", id: "business-append" },
    message: { conversation: "incoming from Business" },
  }), true);
  assert.equal(shouldCacheMessageUpsert("append", {
    key: { fromMe: true, remoteJid: "friend@s.whatsapp.net", id: "owner-append" },
    message: { conversation: ".menu" },
  }), true);
});

test("rejects malformed upserts without a message or chat JID", () => {
  assert.equal(shouldCacheMessageUpsert("notify", { key: { remoteJid: "friend@s.whatsapp.net" } }), false);
  assert.equal(shouldCacheMessageUpsert("append", { key: { id: "missing-chat" }, message: { conversation: "hello" } }), false);
  assert.equal(shouldCacheMessageUpsert("history", {
    key: { fromMe: false, remoteJid: "friend@s.whatsapp.net", id: "history" },
    message: { conversation: "history item" },
  }), false);
});
