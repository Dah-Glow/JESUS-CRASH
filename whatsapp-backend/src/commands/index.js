import { findCommand } from "./registry.js";
import { getMenuConfig } from "../lib/menu-store.js";
import { logger } from "../lib/logger.js";
import { stats } from "../store.js";
import { reportExecution } from "../lib/report.js";
import "./basic.js";
import "./group.js";
import "./media.js";
import "./tools.js";
import "./menu.js";

const autoReplyCooldown = new Map();

function extractText(msg) {
  const message = msg.message || {};
  return (
    message.conversation ||
    message.extendedTextMessage?.text ||
    message.imageMessage?.caption ||
    message.videoMessage?.caption ||
    message.buttonsResponseMessage?.selectedButtonId ||
    message.listResponseMessage?.singleSelectReply?.selectedRowId ||
    ""
  );
}

function extractQuoted(msg) {
  const message = msg.message || {};
  const context =
    message.extendedTextMessage?.contextInfo ||
    message.imageMessage?.contextInfo ||
    message.videoMessage?.contextInfo ||
    message.stickerMessage?.contextInfo ||
    null;
  return context?.quotedMessage || null;
}

export async function handleMessage(sock, msg, entry) {
  const { menu, commands } = getMenuConfig();
  const prefix = menu?.prefix || ".";
  const text = extractText(msg).trim();
  const from = msg.key.remoteJid;
  if (!from) return;

  const isGroup = from.endsWith("@g.us");
  const sender = msg.key.participant || msg.key.remoteJid;
  const pushname = msg.pushName || "User";
  const reply = (body) => sock.sendMessage(from, { text: body }, { quoted: msg });

  const phoneDigits = String(entry.phone || "").replace(/\D/g, "");
  const isOwner = Boolean(phoneDigits) && String(sender).includes(phoneDigits);

  // Auto-reply for direct messages that are not commands (once per minute per chat).
  if (!text.startsWith(prefix) && !isGroup && menu?.autoReply && menu?.welcomeMessage) {
    const last = autoReplyCooldown.get(from) || 0;
    if (Date.now() - last > 60_000) {
      autoReplyCooldown.set(from, Date.now());
      await sock.sendMessage(from, { text: menu.welcomeMessage }).catch(() => {});
    }
    return;
  }

  if (!text.startsWith(prefix)) return;

  const parts = text.slice(prefix.length).trim().split(/\s+/);
  const name = (parts.shift() || "").toLowerCase();
  if (!name) return;

  const def = findCommand(name);
  if (!def) return;

  // Respect the published catalogue: a disabled command never runs.
  const catalogue = commands.find((c) => c.name === def.pattern);
  if (catalogue && catalogue.enabled === false) return;

  if (def.permission === "owner" && !isOwner) {
    await reply("❌ This command is for the bot *owner only*.");
    return;
  }

  const ctx = {
    sock,
    msg,
    entry,
    from,
    sender,
    isGroup,
    pushname,
    args: parts,
    text: text.slice(prefix.length + name.length).trim(),
    reply,
    quoted: extractQuoted(msg),
    prefix,
    menu,
    commands,
    isOwner,
  };

  if (menu?.autoReact) {
    const emoji = def.react || "✅";
    sock.sendMessage(from, { react: { text: emoji, key: msg.key } }).catch(() => {});
  }

  const started = Date.now();
  try {
    await def.run(ctx);
    stats.executions += 1;
    reportExecution({
      entry,
      command: def.pattern,
      status: "success",
      latencyMs: Date.now() - started,
      output: "ok",
      chatType: isGroup ? "group" : "private",
    });
  } catch (error) {
    stats.errors += 1;
    logger.error("command error", { command: def.pattern, error: error.message });
    await reply(`❌ *${def.pattern}* failed: ${error.message}`).catch(() => {});
    reportExecution({
      entry,
      command: def.pattern,
      status: "failed",
      latencyMs: Date.now() - started,
      output: error.message,
      chatType: isGroup ? "group" : "private",
    });
  }
}