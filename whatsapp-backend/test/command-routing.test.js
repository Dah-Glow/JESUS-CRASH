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

test("private mode blocks other users in direct and group chats but keeps owner access", async () => {
  const sessionKey = "private-mode";
  const sock = createSocket();
  const entry = createEntry(sessionKey);
  patchState(sessionKey, { automations: { privateMode: true } });

  await handleMessage(sock, createMessage({ remoteJid: "friend@s.whatsapp.net" }), entry);
  await handleMessage(
    sock,
    createMessage({
      remoteJid: "group@g.us",
      participant: "friend@s.whatsapp.net",
      id: "group-message",
    }),
    entry,
  );
  assert.equal(sock.sent.length, 0);

  await handleMessage(
    sock,
    createMessage({ remoteJid: "friend@s.whatsapp.net", fromMe: true, id: "owner-command" }),
    entry,
  );
  assert.equal(sock.sent.length, 1);
  assert.match(sock.sent[0].content.text, /Bot is online/);
});
