import { register } from "./registry.js";
import { forgetMessages, isTracked, trackedMessages } from "../lib/bot-state.js";
import { canModerate } from "../lib/permissions.js";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

register({
  pattern: "delete",
  alias: ["del"],
  category: "cleanup",
  desc: "Delete the message you replied to",
  usage: "Reply to a message with .delete",
  permission: "everyone",
  run: async (ctx) => {
    const key = ctx.quotedKey;
    if (!key) return ctx.reply("❌ Reply to the message you want deleted.");

    const ours = isTracked(ctx.entry.sessionKey, ctx.from, key.id);
    if (!ours && !(await canModerate(ctx))) {
      return ctx.reply("❌ Only admins can delete another member's message.");
    }

    try {
      await ctx.sock.sendMessage(ctx.from, { delete: { ...key, fromMe: ours || key.fromMe } });
    } catch (error) {
      return ctx.reply(`❌ WhatsApp did not delete it: ${error.message}`);
    }
    forgetMessages(ctx.entry.sessionKey, ctx.from, [key.id]);
    return ctx.reply("✅ Deleted.");
  },
});

register({
  pattern: "clearall",
  alias: ["clearbot"],
  category: "cleanup",
  desc: "Delete the bot's recent messages in this chat",
  usage: ".clearall [count] · .clearall confirm [count]",
  permission: "everyone",
  run: async (ctx) => {
    if (!(await canModerate(ctx))) return ctx.reply("❌ Only admins or the bot owner can clear messages.");

    const tracked = trackedMessages(ctx.entry.sessionKey, ctx.from, MAX_LIMIT);
    if (!tracked.length) {
      return ctx.reply(
        "ℹ️ I have no tracked messages in this chat yet.\n\nWhatsApp gives no way to erase other members' copies of a conversation.",
      );
    }

    const confirming = String(ctx.args[0] || "").toLowerCase() === "confirm";
    const requested = Number(String(ctx.args[confirming ? 1 : 0] || "").replace(/\D/g, "")) || DEFAULT_LIMIT;
    const limit = Math.min(Math.max(requested, 1), MAX_LIMIT, tracked.length);

    if (!confirming) {
      return ctx.reply(
        `🧹 I can delete my last *${limit}* messages in this chat.\n\n` +
          `Run *.clearall confirm ${limit}* to delete them.\n\n` +
          "Only messages I sent are tracked — WhatsApp cannot erase other members' copies of the chat.",
      );
    }

    const batch = tracked.slice(-limit);
    const deleted = [];
    for (const item of batch) {
      try {
        await ctx.sock.sendMessage(ctx.from, {
          delete: { remoteJid: ctx.from, fromMe: true, id: item.id },
        });
        deleted.push(item.id);
      } catch {
        /* WhatsApp refused this one — it stays counted as not deleted */
      }
    }

    forgetMessages(ctx.entry.sessionKey, ctx.from, deleted);
    return ctx.reply(
      `🧹 Deleted *${deleted.length}* of ${batch.length} tracked messages.` +
        (deleted.length < batch.length ? "\nSome were too old for WhatsApp to revoke." : ""),
    );
  },
});