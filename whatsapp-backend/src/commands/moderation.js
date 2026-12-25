import { register } from "./registry.js";
import { getState, saveState } from "../lib/bot-state.js";
import { MAX_WARNINGS, setWarningCount, warningCount } from "../lib/moderation.js";
import { botIsGroupAdmin, canModerate, jidDigits, mentionsOrQuoted } from "../lib/permissions.js";

const TAG_COOLDOWN_MS = 30_000;
const lastTag = new Map();
const CHUNK = 2800;

register({
  pattern: "tagall",
  category: "group",
  desc: "Mention every member of the group",
  usage: ".tagall [message]",
  permission: "everyone",
  run: async (ctx) => {
    if (!ctx.isGroup) return ctx.reply("❌ This command only works inside a group.");
    if (!(await canModerate(ctx))) return ctx.reply("❌ Only group admins or the bot owner can tag everyone.");

    const previous = lastTag.get(ctx.from) || 0;
    if (Date.now() - previous < TAG_COOLDOWN_MS) {
      const wait = Math.ceil((TAG_COOLDOWN_MS - (Date.now() - previous)) / 1000);
      return ctx.reply(`⏳ Please wait ${wait}s before tagging everyone again.`);
    }
    lastTag.set(ctx.from, Date.now());

    let meta;
    try {
      meta = await ctx.sock.groupMetadata(ctx.from);
    } catch {
      return ctx.reply("❌ I could not read the group members. Try again in a moment.");
    }

    const participants = meta.participants
      .map((p) => String(p.id || ""))
      .filter((jid) => jid.includes("@"));
    if (!participants.length) return ctx.reply("❌ No members found in this group.");

    const note = String(ctx.text || "").trim();
    const body = `📢 *Everyone*${note ? `\n\n${note}` : ""}\n\n${participants.map((jid) => `@${jidDigits(jid)}`).join("\n")}`;

    const chunks = [];
    let current = "";
    for (const line of body.split("\n")) {
      if (current.length + line.length + 1 > CHUNK) {
        chunks.push(current);
        current = "";
      }
      current += `${current ? "\n" : ""}${line}`;
    }
    if (current) chunks.push(current);

    for (const chunk of chunks) {
      await ctx.sock.sendMessage(ctx.from, { text: chunk, mentions: participants });
    }
    return null;
  },
});

register({
  pattern: "kick",
  category: "group",
  desc: "Remove a member from the group",
  usage: ".kick @user — or reply to their message",
  permission: "everyone",
  run: async (ctx) => {
    if (!ctx.isGroup) return ctx.reply("❌ This command only works inside a group.");
    if (!(await canModerate(ctx))) return ctx.reply("❌ Only group admins or the bot owner can remove members.");

    const targets = mentionsOrQuoted(ctx);
    if (!targets.length) return ctx.reply("❌ Mention the member or reply to their message with *.kick*");
    if (!(await botIsGroupAdmin(ctx.sock, ctx.from))) {
      return ctx.reply("❌ I need to be a group admin to remove members.");
    }

    let meta;
    try {
      meta = await ctx.sock.groupMetadata(ctx.from);
    } catch {
      return ctx.reply("❌ I could not read the group members. Try again in a moment.");
    }

    const botDigits = jidDigits(ctx.sock.user?.id);
    const ownerDigits = jidDigits(ctx.entry.phone);
    const removable = [];
    const skipped = [];

    for (const jid of targets) {
      const digits = jidDigits(jid);
      const participant = meta.participants.find((p) => jidDigits(p.id) === digits);
      if (!participant) skipped.push(`+${digits} (not in this group)`);
      else if (digits === botDigits) skipped.push(`+${digits} (that is me)`);
      else if (digits === ownerDigits) skipped.push(`+${digits} (the bot owner)`);
      else if (participant.admin) skipped.push(`+${digits} (a group admin)`);
      else removable.push(participant.id);
    }

    if (!removable.length) return ctx.reply(`❌ Nothing to remove:\n${skipped.map((s) => `• ${s}`).join("\n")}`);

    try {
      await ctx.sock.groupParticipantsUpdate(ctx.from, removable, "remove");
    } catch (error) {
      return ctx.reply(`❌ WhatsApp refused the removal: ${error.message}`);
    }

    const lines = [`✅ Removed: ${removable.map((jid) => `@${jidDigits(jid)}`).join(", ")}`];
    if (skipped.length) lines.push(`Skipped: ${skipped.join(", ")}`);
    return ctx.sock.sendMessage(ctx.from, { text: lines.join("\n\n"), mentions: removable });
  },
});

register({
  pattern: "antibadword",
  alias: ["antitoxic"],
  category: "moderation",
  desc: "Warn members who use banned words, remove them on the third warning",
  usage: ".antibadword on | off | status",
  permission: "everyone",
  run: async (ctx) => {
    if (!(await canModerate(ctx))) return ctx.reply("❌ Only group admins or the bot owner can change moderation.");
    const state = getState(ctx.entry.sessionKey);
    const action = String(ctx.args[0] || "status").toLowerCase();

    if (!["on", "off", "enable", "disable", "status"].includes(action)) {
      return ctx.reply("❌ Usage: *.antibadword on* · *.antibadword off* · *.antibadword status*");
    }
    if (action === "status") {
      return ctx.reply(
        `🛡️ Anti-badword is *${state.automations.antibadword ? "ON" : "OFF"}*\n` +
          `🚫 Banned words: *${state.badwords.length}*\n` +
          `⚠️ Removal after: *${MAX_WARNINGS} warnings*`,
      );
    }
    const value = action === "on" || action === "enable";
    saveState(ctx.entry.sessionKey, { ...state, automations: { ...state.automations, antibadword: value } });
    return ctx.reply(
      `✅ Anti-badword turned *${value ? "ON" : "OFF"}*.` +
        (value && !state.badwords.length ? "\n\nAdd words with *.badword add <word>*" : ""),
    );
  },
});

register({
  pattern: "badword",
  alias: ["badwords"],
  category: "moderation",
  desc: "Manage the banned-word list",
  usage: ".badword add <word> · .badword remove <word> · .badword list",
  permission: "everyone",
  run: async (ctx) => {
    if (!(await canModerate(ctx))) return ctx.reply("❌ Only group admins or the bot owner can change the banned words.");

    const state = getState(ctx.entry.sessionKey);
    const sub = String(ctx.args[0] || "list").toLowerCase();
    const word = ctx.text.split(/\s+/).slice(1).join(" ").trim().toLowerCase();

    if (sub === "list") {
      if (!state.badwords.length) return ctx.reply("📋 No banned words yet. Add one with *.badword add <word>*");
      return ctx.reply(`🚫 *Banned words (${state.badwords.length})*\n\n${state.badwords.map((w) => `• ${w}`).join("\n")}`);
    }
    if (!["add", "remove", "delete"].includes(sub)) {
      return ctx.reply("❌ Usage: *.badword add <word>* · *.badword remove <word>* · *.badword list*");
    }
    if (!word) return ctx.reply(`❌ Usage: *.badword ${sub} <word>*`);

    if (sub === "add") {
      if (state.badwords.includes(word)) return ctx.reply(`ℹ️ *${word}* is already banned.`);
      if (state.badwords.length >= 200) return ctx.reply("❌ The list is full (200 words). Remove one first.");
      saveState(ctx.entry.sessionKey, { ...state, badwords: [...state.badwords, word] });
      return ctx.reply(
        `✅ Added *${word}*.` +
          (state.automations.antibadword ? "" : "\nAnti-badword is off — turn it on with *.antibadword on*"),
      );
    }

    if (!state.badwords.includes(word)) return ctx.reply(`ℹ️ *${word}* is not on the list.`);
    saveState(ctx.entry.sessionKey, { ...state, badwords: state.badwords.filter((w) => w !== word) });
    return ctx.reply(`✅ Removed *${word}*.`);
  },
});

register({
  pattern: "warnings",
  alias: ["warns"],
  category: "moderation",
  desc: "Show how many warnings a member has",
  usage: ".warnings @user — or reply to their message",
  permission: "everyone",
  run: async (ctx) => {
    const target = mentionsOrQuoted(ctx)[0];
    if (target && !(await canModerate(ctx))) {
      return ctx.reply("❌ Only admins can check another member's warnings.");
    }
    const jid = target || ctx.sender;
    const state = getState(ctx.entry.sessionKey);
    const count = warningCount(state, ctx.from, jid);
    return ctx.sock.sendMessage(ctx.from, {
      text: `⚠️ *Warnings for @${jidDigits(jid)}:* ${count}/${MAX_WARNINGS}`,
      mentions: [jid],
    });
  },
});

register({
  pattern: "resetwarnings",
  alias: ["resetwarn", "clearwarn"],
  category: "moderation",
  desc: "Clear a member's warnings",
  usage: ".resetwarnings @user",
  permission: "everyone",
  run: async (ctx) => {
    if (!(await canModerate(ctx))) return ctx.reply("❌ Only group admins or the bot owner can reset warnings.");
    const targets = mentionsOrQuoted(ctx);
    if (!targets.length) return ctx.reply("❌ Mention the member or reply to their message with *.resetwarnings*");

    const state = getState(ctx.entry.sessionKey);
    for (const jid of targets) setWarningCount(state, ctx.from, jid, 0);
    saveState(ctx.entry.sessionKey, state);
    return ctx.sock.sendMessage(ctx.from, {
      text: `✅ Warnings cleared for ${targets.map((jid) => `@${jidDigits(jid)}`).join(", ")}.`,
      mentions: targets,
    });
  },
});