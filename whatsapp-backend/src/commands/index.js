import { findCommand } from "./registry.js";
import { getMenuConfig } from "../lib/menu-store.js";
import { getState, isTracked } from "../lib/bot-state.js";
import { isAllowed, isOwner, isStaff } from "../lib/permissions.js";
import { enforceBadwords } from "../lib/moderation.js";
import { logger } from "../lib/logger.js";
import { stats } from "../store.js";
import { reportExecution } from "../lib/report.js";
import "./basic.js";
import "./group.js";
import "./media.js";
import "./tools.js";
import "./menu.js";
import "./automation.js";
import "./moderation.js";
import "./access.js";
import "./cleanup.js";
import "./viewonce.js";
import "./updates.js";
import "./ai.js";
import "./extras.js";

const autoReplyCooldown = new Map();

const AUTO_REACTION_EMOJIS = [
  "😍", "❤️", "🔥", "😂", "💯", "👍", "🙏", "👏", "🥰", "😎",
  "✨", "💜", "💙", "💚", "🖤", "🤍", "😮", "😢", "🤔", "🎉",
  "🚀", "🌹", "💫", "🫶", "🤝", "👌", "👀", "🥳", "😇", "🤣",
  "🙌", "💖", "⚡", "🏆", "💎", "🌟", "🥹", "😴", "🤯", "💐",
];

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

function extractContext(msg) {
  const message = msg.message || {};
  return (
    message.extendedTextMessage?.contextInfo ||
    message.imageMessage?.contextInfo ||
    message.videoMessage?.contextInfo ||
    message.stickerMessage?.contextInfo ||
    message.documentMessage?.contextInfo ||
    message.audioMessage?.contextInfo ||
    null
  );
}

async function sendAutomaticReaction(sock, msg, emoji, logger) {
  const originalKey = msg?.key;
  if (
    !originalKey?.remoteJid ||
    !originalKey?.id ||
    originalKey.fromMe !== false
  ) {
    return false;
  }

  // Keep Baileys' original message key intact. In v7, remoteJid/participant
  // may be LIDs, while the *Alt fields* hold their PN counterparts. Rebuilding
  // the key from a phone number can make WhatsApp treat it as a different
  // message, so pass the original key (including both alternate identifiers).
  const targetKey = { ...originalKey };
  const chat = targetKey.remoteJid;
  const group = chat.endsWith("@g.us");
  if (group && !targetKey.participant && !targetKey.participantAlt) {
    logger.warn("automatic group reaction skipped: sender participant is missing", {
      chatType: "group",
      messageId: targetKey.id,
      hasParticipantAlt: Boolean(targetKey.participantAlt),
    });
    return false;
  }

  try {
    const sent = await sock.sendMessage(chat, {
      react: { text: emoji, key: targetKey },
    });
    logger.info("automatic WhatsApp reaction accepted by socket", {
      chatType: group ? "group" : "direct",
      messageId: targetKey.id,
      reactionMessageId: sent?.key?.id || null,
      usedLid: String(chat).endsWith("@lid"),
      hasAlternateChatJid: Boolean(targetKey.remoteJidAlt),
      hasGroupParticipant: Boolean(targetKey.participant || targetKey.participantAlt),
      recipientDeliveryConfirmed: false,
    });
    return true;
  } catch (error) {
    logger.warn("automatic WhatsApp reaction send failed", {
      chatType: group ? "group" : "direct",
      messageId: targetKey.id,
      error: String(error?.message || error).slice(0, 200),
    });
    return false;
  }
}

export async function handleMessage(sock, msg, entry) {
  const { menu, commands } = getMenuConfig();
  const prefix = menu?.prefix || ".";
  const text = extractText(msg).trim();
  const isStickerEmojiCommand = text === "✌🏻";
  const isCommand = text.startsWith(prefix) || isStickerEmojiCommand;
  const from = msg.key.remoteJid;
  if (!from) return;
  if (msg.key?.fromMe && !isCommand) return;

  const isGroup = from.endsWith("@g.us");
  const sender = msg.key.fromMe
    ? sock.user?.id || entry.phone || msg.key.remoteJid
    : msg.key.participant || msg.key.remoteJid;
  const pushname = msg.pushName || "User";
  const reply = (body) => sock.sendMessage(from, { text: body }, { quoted: msg });

  const state = getState(entry.sessionKey);
  const owner = isOwner(entry, sender);
  const staff = isStaff(entry, state, sender);
  const context = extractContext(msg);

  // React to every incoming DM/group message with a varied emoji. Outgoing
  // messages from the linked owner are deliberately excluded to prevent loops.
  const reactEnabled = state.automations.autoReact !== false &&
    (isGroup ? state.automations.autoReactGroups !== false : state.automations.autoReactDms !== false);
  if (!msg.key?.fromMe && reactEnabled) {
    const emoji = AUTO_REACTION_EMOJIS[Math.floor(Math.random() * AUTO_REACTION_EMOJIS.length)];
    // Reactions are independent of privateMode and public-command permissions.
    // Await the protocol send so failures are observable instead of silently
    // appearing only on the linked owner's device.
    await sendAutomaticReaction(sock, msg, emoji, logger);
  }

  // Auto-read: mark it seen before anything else can fail.
  if (state.automations.autoread) sock.readMessages([msg.key]).catch(() => {});

  // Moderation runs on every group message, not only on commands.
  if (isGroup && text) {
    await enforceBadwords({ sock, msg, entry, from, sender, text }).catch((error) =>
      logger.warn("badword check failed", { error: error.message }),
    );
  }

  // Private mode blocks unsolicited chat, not public bot commands.
  // Every command still passes through its own owner/staff/group permission checks below.
  if (!isCommand && state.automations.privateMode && !staff && !isAllowed(entry, state, sender)) return;

  // Multi-system AI: OFF by default; group responses require an explicit mention.
  if (!isCommand) {
    const { getAiConfig, generateAiReply } = await import("../lib/ai-engine.js");
    const aiConfig = getAiConfig(entry.sessionKey);
    const botJid = String(sock.user?.id || "").split(":")[0];
    const isMentioned = (context?.mentionedJid || []).some((jid) => String(jid).split(":")[0] === botJid);
    if (aiConfig.enabled && text && (!isGroup || (aiConfig.groupEnabled && isMentioned))) {
      const answer = await generateAiReply({ sessionKey: entry.sessionKey, chatId: from, text, pushname });
      if (answer) { await sock.sendMessage(from, { text: answer }, { quoted: msg }); return; }
    }
  }

  // Auto-reply for direct messages that are not commands (once per minute per chat).
  if (!isCommand && !isGroup && menu?.autoReply && menu?.welcomeMessage) {
    const last = autoReplyCooldown.get(from) || 0;
    if (Date.now() - last > 60_000) {
      autoReplyCooldown.set(from, Date.now());
      await sock.sendMessage(from, { text: menu.welcomeMessage }).catch(() => {});
    }
    return;
  }

  if (!isCommand) return;

  const parts = isStickerEmojiCommand ? ["✌🏻"] : text.slice(prefix.length).trim().split(/\s+/);
  const name = (parts.shift() || "").toLowerCase();
  if (!name) return;

  const def = findCommand(name);
  if (!def) return;

  // Respect the published catalogue: a disabled command never runs.
  const catalogue = commands.find((c) => c.name === def.pattern);
  if (catalogue && catalogue.enabled === false) return;

  if (def.permission === "owner" && !owner) {
    await reply("❌ This command is for the bot *owner only*.");
    return;
  }
  if (def.permission === "staff" && !staff) {
    await reply("❌ This command is for the bot *owner* and *sudo users*.");
    return;
  }

  // The quoted message, as a key WhatsApp can delete and as a target to act on.
  let quotedKey = null;
  if (context?.stanzaId) {
    quotedKey = {
      remoteJid: from,
      fromMe: isTracked(entry.sessionKey, from, context.stanzaId),
      id: context.stanzaId,
      ...(context.participant ? { participant: context.participant } : {}),
    };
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
    quoted: context?.quotedMessage || null,
    quotedContext: context,
    quotedKey,
    prefix,
    menu,
    commands,
    state,
    isOwner: owner,
    isStaff: staff,
  };

  // Auto-typing wraps the real work: composing while it runs, paused after.
  const typing = state.automations.autotyping;
  if (typing) {
    sock.presenceSubscribe(from).catch(() => {});
    sock.sendPresenceUpdate("composing", from).catch(() => {});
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
  } finally {
    if (typing) {
      sock.sendPresenceUpdate("paused", from).catch(() => {});
    }
  }
}