import { findCommand } from "./registry.js";
import { getMenuConfig } from "../lib/menu-store.js";
import { getState, isTracked } from "../lib/bot-state.js";
import { isAllowed, isOwner, isStaff, resolveIdentity } from "../lib/permissions.js";
import { enforceBadwords } from "../lib/moderation.js";
import { logger } from "../lib/logger.js";
import { stats } from "../store.js";
import { reportExecution } from "../lib/report.js";
import { recordCommand, getBotStatistics } from "../lib/bot-statistics.js";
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
import "./legacy.js";
import { register } from "./registry.js";

register({
  pattern: "create",
  category: "system",
  desc: "Show persistent WhatsApp connection, uptime, restart and usage statistics",
  permission: "owner",
  run: async (ctx) => {
    const s = getBotStatistics(ctx.entry.sessionKey, ctx.entry.status || "unknown");
    const date = (value) => value ? new Date(value).toLocaleString() : "Not recorded yet";
    const body = [
      `📡 Connection: *${s.currentStatus.toUpperCase()}*`,
      `⏱️ Current connected time: *${s.connectionDuration}*`,
      `🗓️ First connected: *${date(s.firstConnectedAt)}*`,
      `🔌 WhatsApp disconnects: *${s.whatsappDisconnects}*`,
      `🔄 Successful reconnects: *${s.successfulReconnects}*`,
      `💥 Detected crashes: *${s.crashes}*`,
      `♻️ Backend starts/restarts: *${s.restarts}*`,
      `⌛ Total downtime: *${s.downtime}*`,
      `📴 Last disconnected: *${date(s.lastDisconnectedAt)}*`,
      `🟢 Last reconnected: *${date(s.lastReconnectedAt)}*`,
      `📨 Messages processed: *${s.messagesProcessed}*`,
      `⚙️ Commands executed: *${s.commandsExecuted}*`,
      `⚠️ Errors: *${s.errors}*`,
      `🤖 Bot version: *${process.env.npm_package_version || "package version unavailable"}*`,
      `📦 Baileys: *${s.baileysVersion}*`,
    ].join("\n");
    return replyPanel(ctx, "BOT STATISTICS", body, "📊");
  },
});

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

async function sendAutomaticReaction(sock, msg, emoji, logger, entry) {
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
  const group = targetKey.remoteJid.endsWith("@g.us");
  const chat = targetKey.remoteJid;
  if (group && !targetKey.participant && !targetKey.participantAlt) {
    logger.warn("automatic group reaction skipped: sender participant is missing", {
      chatType: "group",
      messageId: targetKey.id,
      hasParticipantAlt: Boolean(targetKey.participantAlt),
    });
    return false;
  }

  try {
    entry.recentReactions ||= new Map();
    const dedupeKey = `${targetKey.remoteJid}::${targetKey.participant || ""}::${targetKey.id}`;
    const now = Date.now();
    for (const [key, seenAt] of entry.recentReactions) {
      if (now - seenAt > 10 * 60_000) entry.recentReactions.delete(key);
    }
    if (entry.recentReactions.has(dedupeKey)) {
      logger.info("automatic WhatsApp reaction skipped as duplicate", {
        chatType: group ? "group" : "direct",
        messageId: targetKey.id,
      });
      return false;
    }
    entry.recentReactions.set(dedupeKey, now);
    while (entry.reactionIds && entry.recentReactions.size > 2000) {
      entry.recentReactions.delete(entry.recentReactions.keys().next().value);
    }

    const sent = await sock.sendMessage(chat, {
      react: { text: emoji, key: targetKey },
    });
    entry.reactionDeliveries ||= new Map();
    if (sent?.key?.id) entry.reactionDeliveries.set(sent.key.id, targetKey.id);
    logger.info("automatic WhatsApp reaction accepted by socket", {
      chatType: group ? "group" : "direct",
      messageId: targetKey.id,
      reactionMessageId: sent?.key?.id || null,
      usedLid: String(chat).endsWith("@lid"),
      hasAlternateChatJid: Boolean(targetKey.remoteJidAlt),
      hasGroupParticipant: Boolean(targetKey.participant || targetKey.participantAlt),
      recipientDeliveryConfirmed: false,
      socketResponseMessageId: sent?.key?.id || null,
      originalMessageId: targetKey.id,
      reactionDeliveryNotYetConfirmed: true,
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
  const rawFrom = msg.key.remoteJid;
  const isGroup = rawFrom.endsWith("@g.us");
  // Use Baileys' original chat JID for sends and quoted keys. PN/LID
  // alternates are identity aliases only; rewriting the destination can make
  // a valid incoming message reply to an address WhatsApp will not route.
  const from = rawFrom;
  if (!from) return;
  if (msg.key?.fromMe && !isCommand) return;

  const sender = msg.key.fromMe
    ? sock.user?.id || entry.phone || msg.key.remoteJid
    : msg.key.participantAlt || msg.key.participant || msg.key.remoteJidAlt || msg.key.remoteJid;
  const senderCandidates = await resolveIdentity(
    sock,
    sender,
    msg.key.participant,
    msg.key.participantAlt,
    msg.key.remoteJid,
    msg.key.remoteJidAlt,
  );
  const pushname = msg.pushName || "User";
  const reply = (body) => sock.sendMessage(from, { text: body }, { quoted: msg });

  const state = getState(entry.sessionKey);
  const owner = senderCandidates.some((jid) => isOwner(entry, jid));
  const staff = owner || senderCandidates.some((jid) => isStaff(entry, state, jid));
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
    await sendAutomaticReaction(sock, msg, emoji, logger, entry);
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
  if (!isCommand && state.automations.privateMode && !staff &&
    !senderCandidates.some((jid) => isAllowed(entry, state, jid))) return;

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

  const normalizedPermission = def.permission === "staff" ? "sudo" : (def.permission || "everyone");
  let permissionDecision = "allowed";
  let deniedReason = null;
  if (normalizedPermission === "owner" && !owner) {
    permissionDecision = "denied";
    deniedReason = "owner";
  } else if (normalizedPermission === "sudo" && !staff) {
    permissionDecision = "denied";
    deniedReason = "sudo";
  } else if (normalizedPermission === "everyone" && state.automations.privateMode && !owner && !staff) {
    const allowed = senderCandidates.some((jid) => isAllowed(entry, state, jid));
    if (!allowed) {
      permissionDecision = "denied";
      deniedReason = "private-mode";
    }
  }

  logger.info("command permission decision", {
    command: def.pattern,
    chatType: isGroup ? "group" : "private",
    senderIdentityType: senderCandidates.some((jid) => String(jid).endsWith("@lid")) ? "lid" : "pn",
    permissionCategory: normalizedPermission,
    recognizedAs: owner ? "owner" : (staff ? "sudo" : "regular"),
    publicMode: !state.automations.privateMode,
    privateMode: state.automations.privateMode,
    permissionDecision,
  });
  if (permissionDecision === "denied") {
    const message = deniedReason === "owner"
      ? "❌ This command is for the bot *owner only*."
      : deniedReason === "sudo"
        ? "❌ This command is for the bot *owner* and *sudo users*."
        : "❌ This command requires private-mode access. Ask the owner to add you with *.pair*.";
    await reply(message);
    reportExecution({
      entry,
      command: def.pattern,
      status: "denied",
      latencyMs: 0,
      output: deniedReason,
      chatType: isGroup ? "group" : "private",
    });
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
    recordCommand(entry.sessionKey);
    await def.run(ctx);
    stats.executions += 1;
    logger.info("command execution success", {
      command: def.pattern,
      chatType: isGroup ? "group" : "private",
      senderIdentityType: senderCandidates.some((jid) => String(jid).endsWith("@lid")) ? "lid" : "pn",
      permissionCategory: normalizedPermission,
      recognizedAs: owner ? "owner" : (staff ? "sudo" : "regular"),
      publicMode: !state.automations.privateMode,
      privateMode: state.automations.privateMode,
      latencyMs: Date.now() - started,
    });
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
    recordError(entry.sessionKey);
    logger.error("command execution failure", {
      command: def.pattern,
      chatType: isGroup ? "group" : "private",
      senderIdentityType: senderCandidates.some((jid) => String(jid).endsWith("@lid")) ? "lid" : "pn",
      permissionCategory: normalizedPermission,
      recognizedAs: owner ? "owner" : (staff ? "sudo" : "regular"),
      publicMode: !state.automations.privateMode,
      privateMode: state.automations.privateMode,
      errorCategory: error?.name || "Error",
      error: error.message,
    });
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