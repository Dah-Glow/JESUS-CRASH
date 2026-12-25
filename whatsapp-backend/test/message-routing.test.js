import test from "node:test";
import assert from "node:assert/strict";
import { shouldProcessMessage } from "../src/lib/message-routing.js";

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
