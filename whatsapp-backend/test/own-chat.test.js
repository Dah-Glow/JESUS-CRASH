import test from "node:test";
import assert from "node:assert/strict";
import { isOwnChat, shouldProcessMessage } from "../src/lib/connected-message.js";

test("recognizes the linked account's normalized phone JID", () => {
  const sock = { user: { id: "15551234567:4@s.whatsapp.net" } };

  assert.equal(isOwnChat(sock, "15551234567@s.whatsapp.net"), true);
});

test("recognizes the linked account's LID self-chat", () => {
  const sock = { user: { id: "15551234567:4@s.whatsapp.net", lid: "987654321@lid" } };

  assert.equal(isOwnChat(sock, "987654321@lid"), true);
});

test("does not treat a different chat as the linked account's self-chat", () => {
  const sock = { user: { id: "15551234567:4@s.whatsapp.net", lid: "987654321@lid" } };

  assert.equal(isOwnChat(sock, "15557654321@s.whatsapp.net"), false);
  assert.equal(isOwnChat(sock, undefined), false);
});

test("processes incoming chats and owner self-chat messages, but not the owner's messages elsewhere", () => {
  const sock = { user: { id: "15551234567:4@s.whatsapp.net", lid: "987654321@lid" } };

  assert.equal(shouldProcessMessage(sock, { key: { fromMe: false, remoteJid: "15557654321@s.whatsapp.net" } }), true);
  assert.equal(shouldProcessMessage(sock, { key: { fromMe: true, remoteJid: "987654321@lid" } }), true);
  assert.equal(shouldProcessMessage(sock, { key: { fromMe: true, remoteJid: "15557654321@s.whatsapp.net" } }), false);
});
