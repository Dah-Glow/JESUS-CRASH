import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const testDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jesus-crash-whatsapp-test-"));
process.env.SESSION_DIR = testDataDir;
process.env.KNIGHTFLOW_SECRET = "";
process.env.WHATSAPP_BACKEND_SECRET = "";

const { handleMessage } = await import("../src/commands/index.js");
const { patchState, saveState } = await import("../src/lib/bot-state.js");

after(() => fs.rmSync(testDataDir, { recursive: true, force: true }));

function createEntry(sessionKey) {
  return {
    sessionKey,
    phone: "15551234567",
    name: "Test session",
    userId: null,
  };
}

function createSocket() {
  const sent = [];
  return {
    sent,
    user: { id: "15551234567:4@s.whatsapp.net" },
    sendMessage: async (jid, content) => {
      sent.push({ jid, content });
      return { key: { id: `reply-${sent.length}`, remoteJid: jid } };
    },
  };
}

function createMessage({ remoteJid, fromMe = false, participant, participantAlt, remoteJidAlt, id = "incoming", text = ".alive" }) {
  return {
    key: { remoteJid, remoteJidAlt, fromMe, participant, participantAlt, id },
    message: { conversation: text },
  };
}

test("owner can run .menu in a different chat from the linked account", async () => {
  const sock = createSocket();
  const chat = "friend@s.whatsapp.net";

  await handleMessage(
    sock,
    createMessage({ remoteJid: chat, fromMe: true, id: "owner-menu", text: ".menu" }),
    createEntry("owner-any-chat"),
  );

  assert.ok(sock.sent.some(({ jid, content }) => jid === chat && content.text?.includes("MENU")));
});

test("direct LID chat replies keep the original remoteJid instead of rewriting to remoteJidAlt", async () => {
  const sock = createSocket();
  const lid = "123456789@lid";
  const pn = "15550003333@s.whatsapp.net";

  await handleMessage(
    sock,
    createMessage({
      remoteJid: lid,
      remoteJidAlt: pn,
      id: "lid-menu",
      text: ".menu",
    }),
    createEntry("lid-reply-route"),
  );

  assert.ok(sock.sent.some(({ jid, content }) => jid === lid && content.text?.includes("MENU")));
  assert.equal(sock.sent.some(({ jid, content }) => jid === pn && content.text?.includes("MENU")), false);
});

test("other users can run commands while public mode is enabled", async () => {
  const sock = createSocket();
  const chat = "friend@s.whatsapp.net";

  await handleMessage(
    sock,
    createMessage({ remoteJid: chat, text: ".menu" }),
    createEntry("public-mode"),
  );

  assert.ok(sock.sent.some(({ jid, content }) => jid === chat && content.text?.includes("MENU")));
});

test("private mode blocks unsolicited messages and unpaired regular command access", async () => {
  const sessionKey = "private-mode";
  const sock = createSocket();
  const entry = createEntry(sessionKey);
  const chat = "friend@s.whatsapp.net";
  patchState(sessionKey, { automations: { privateMode: true } });

  // Private mode suppresses unsolicited replies, but the new auto-react feature
  // still reacts to the incoming message. It must not send an unsolicited text reply.
  await handleMessage(sock, createMessage({ remoteJid: chat, text: "hey bot" }), entry);
  assert.equal(sock.sent.length, 1);
  assert.equal(sock.sent[0].content.react?.key?.id, "incoming");

  // Regular users are restricted while private mode is enabled.
  await handleMessage(sock, createMessage({ remoteJid: chat, id: "friend-ping", text: ".ping" }), entry);
  assert.match(sock.sent.at(-1).content.text, /private-mode access/i);

  // The public menu is also restricted to the private-mode allowlist.
  await handleMessage(sock, createMessage({ remoteJid: chat, id: "friend-menu", text: ".menu" }), entry);
  assert.match(sock.sent.at(-1).content.text, /private-mode access/i);

  // Owner-only commands remain protected.
  await handleMessage(sock, createMessage({ remoteJid: chat, id: "friend-sudo", text: ".sudo list" }), entry);
  assert.match(sock.sent.at(-1).content.text, /owner only/i);

  // The linked owner can still use ordinary commands in another chat.
  await handleMessage(
    sock,
    createMessage({ remoteJid: chat, fromMe: true, id: "owner-alive", text: ".alive" }),
    entry,
  );
  assert.ok(sock.sent.some(({ jid, content }) => jid === chat && /Bot is online/i.test(content.text || "")));
});

test("sudo identity persists and matches PN and LID alternatives", async () => {
  const sessionKey = "sudo-pn-lid";
  const sock = createSocket();
  const entry = createEntry(sessionKey);
  saveState(sessionKey, { sudo: ["15559876543@s.whatsapp.net"], automations: { privateMode: false } });

  await handleMessage(
    sock,
    createMessage({
      remoteJid: "group@g.us",
      participant: "123456789@lid",
      participantAlt: "15559876543@s.whatsapp.net",
      id: "sudo-lid-ping",
      text: ".ping",
    }),
    entry,
  );
  assert.ok(sock.sent.some(({ jid, content }) => jid === "group@g.us" && /PONG/i.test(content.text || "")));

  await handleMessage(
    sock,
    createMessage({
      remoteJid: "group@g.us",
      participant: "123456789@lid",
      participantAlt: "15559876543@s.whatsapp.net",
      id: "sudo-owner-command",
      text: ".sudo list",
    }),
    entry,
  );
  assert.match(sock.sent.at(-1).content.text, /owner only/i);
});

test("paired regular users keep private-mode access and unpaired users stay denied", async () => {
  const sessionKey = "paired-private";
  const sock = createSocket();
  const entry = createEntry(sessionKey);
  patchState(sessionKey, {
    automations: { privateMode: true },
    allowed: ["15550001111@s.whatsapp.net"],
  });

  await handleMessage(
    sock,
    createMessage({
      remoteJid: "15550001111@s.whatsapp.net",
      remoteJidAlt: "15550001111@s.whatsapp.net",
      id: "paired-ping",
      text: ".ping",
    }),
    entry,
  );
  assert.ok(sock.sent.some(({ content }) => /PONG/i.test(content.text || "")));

  await handleMessage(
    sock,
    createMessage({ remoteJid: "15550002222@s.whatsapp.net", id: "unpaired-ping", text: ".ping" }),
    entry,
  );
  assert.match(sock.sent.at(-1).content.text, /private-mode access/i);
});

test("direct and group reactions preserve original key and target PN/LID alternates", async () => {
  const sock = createSocket();
  const entry = createEntry("reaction-lid");

  await handleMessage(
    sock,
    createMessage({
      remoteJid: "123456789@lid",
      remoteJidAlt: "15550003333@s.whatsapp.net",
      id: "lid-direct-reaction",
      text: "hello",
    }),
    entry,
  );
  const direct = sock.sent.find(({ content }) => content.react);
  assert.equal(direct.jid, "123456789@lid");
  assert.equal(direct.content.react.key.id, "lid-direct-reaction");
  assert.equal(direct.content.react.key.remoteJid, "123456789@lid");
  assert.equal(direct.content.react.key.remoteJidAlt, "15550003333@s.whatsapp.net");

  await handleMessage(
    sock,
    createMessage({
      remoteJid: "120363000@g.us",
      participant: "123456789@lid",
      participantAlt: "15550004444@s.whatsapp.net",
      id: "lid-group-reaction",
      text: "hello",
    }),
    entry,
  );
  const group = sock.sent.filter(({ content }) => content.react).at(-1);
  assert.equal(group.jid, "120363000@g.us");
  assert.equal(group.content.react.key.id, "lid-group-reaction");
  assert.equal(group.content.react.key.participant, "123456789@lid");
  assert.equal(group.content.react.key.participantAlt, "15550004444@s.whatsapp.net");
});
