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
const { patchState } = await import("../src/lib/bot-state.js");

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

function createMessage({ remoteJid, fromMe = false, participant, id = "incoming", text = ".alive" }) {
  return {
    key: { remoteJid, fromMe, participant, id },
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

test("private mode blocks unsolicited messages but keeps public commands available to everyone", async () => {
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

  // Public commands remain usable by a friend, including while private mode is enabled.
  await handleMessage(sock, createMessage({ remoteJid: chat, id: "friend-ping", text: ".ping" }), entry);
  assert.ok(sock.sent.some(({ jid, content }) => jid === chat && /PONG/i.test(content.text || "")));

  // The menu is explicitly public even while the owner's private-mode toggle is on.
  await handleMessage(sock, createMessage({ remoteJid: chat, id: "friend-menu", text: ".menu" }), entry);
  assert.ok(sock.sent.some(({ jid, content }) => jid === chat && /Commands:/i.test(content.text || "")));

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
