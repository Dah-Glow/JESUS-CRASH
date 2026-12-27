import { register } from "./registry.js";
import { audit, getState, saveState } from "../lib/bot-state.js";
import { isOwner, jidDigits, mentionsOrQuoted } from "../lib/permissions.js";

const SUDO_HELP =
  "🛡️ *Sudo access*\n\n" +
  "• *.sudo add @user* — grant bot admin access\n" +
  "• *.sudo remove @user* — revoke it\n" +
  "• *.sudo list* — who has access\n\n" +
  "Only the bot owner can change sudo access. Sudo users can run owner-level automation and moderation commands.";

const PAIR_HELP =
  "🔐 *Private-mode access*\n\n" +
  "• *.pair add <number>* — send an authorisation request\n" +
  "• *.pair remove <number>* — revoke access\n" +
  "• *.pair list* — who is authorised\n" +
  "• *.pair help* — this message\n\n" +
  "The person must reply *.pair confirm* from their own WhatsApp before access is granted.";

function numberFrom(ctx) {
  const mentioned = mentionsOrQuoted(ctx)[0];
  if (mentioned) return jidDigits(mentioned);
  return String(ctx.args[1] || "").replace(/\D/g, "");
}

register({
  pattern: "sudo",
  category: "access",
  desc: "Grant or revoke bot administrator access",
  usage: ".sudo add | remove | list | help",
  permission: "owner",
  run: async (ctx) => {
    const state = getState(ctx.entry.sessionKey);
    const sub = String(ctx.args[0] || "list").toLowerCase();

    if (sub === "help") return ctx.reply(SUDO_HELP);
    if (sub === "list") {
      if (!state.sudo.length) return ctx.reply("🛡️ No sudo users yet. Add one with *.sudo add @user*");
      return ctx.reply(
        `🛡️ *Sudo users (${state.sudo.length})*\n\n${state.sudo.map((jid, i) => `${i + 1}. +${jidDigits(jid)}`).join("\n")}`,
      );
    }
    if (sub !== "add" && sub !== "remove") return ctx.reply(SUDO_HELP);

    const digits = numberFrom(ctx);
    if (!digits) return ctx.reply("❌ Mention the person, reply to their message, or give their number.");
    if (isOwner(ctx.entry, `${digits}@s.whatsapp.net`)) {
      return ctx.reply("ℹ️ That is the bot owner — owner access cannot be changed.");
    }

    const exists = state.sudo.some((jid) => jidDigits(jid) === digits);

    if (sub === "add") {
      if (exists) return ctx.reply(`ℹ️ +${digits} already has sudo access.`);
      if (state.sudo.length >= 50) return ctx.reply("❌ Sudo list is full (50 users).");
      saveState(ctx.entry.sessionKey, { ...state, sudo: [...state.sudo, `${digits}@s.whatsapp.net`] });
      audit(ctx.entry.sessionKey, { by: jidDigits(ctx.sender), action: "sudo.add", target: digits });
      return ctx.reply(`✅ +${digits} now has sudo access.`);
    }

    if (!exists) return ctx.reply(`ℹ️ +${digits} does not have sudo access.`);
    saveState(ctx.entry.sessionKey, {
      ...state,
      sudo: state.sudo.filter((jid) => jidDigits(jid) !== digits),
    });
    audit(ctx.entry.sessionKey, { by: jidDigits(ctx.sender), action: "sudo.remove", target: digits });
    return ctx.reply(`✅ +${digits} lost sudo access.`);
  },
});


function directTargetDigits(ctx) {
  const mentioned = mentionsOrQuoted(ctx)[0];
  if (mentioned) return jidDigits(mentioned);
  return String(ctx.args[0] || "").replace(/\\D/g, "");
}

register({
  pattern: "setsudo",
  alias: ["addsudo", "addowner"],
  category: "owner",
  desc: "Grant sudo access to a WhatsApp user",
  permission: "owner",
  run: async (ctx) => {
    const digits = directTargetDigits(ctx);
    if (digits.length < 7 || digits.length > 16) {
      return ctx.reply("❌ Mention a user, reply to their message, or use .setsudo <international-number>.");
    }
    if (isOwner(ctx.entry, `${digits}@s.whatsapp.net`)) {
      return ctx.reply("ℹ️ The bot owner already has full access.");
    }
    const state = getState(ctx.entry.sessionKey);
    if (state.sudo.some((jid) => jidDigits(jid) === digits)) {
      return ctx.reply(`ℹ️ +${digits} already has sudo access.`);
    }
    if (state.sudo.length >= 50) return ctx.reply("❌ Sudo list is full (50 users).");
    saveState(ctx.entry.sessionKey, { ...state, sudo: [...state.sudo, `${digits}@s.whatsapp.net`] });
    audit(ctx.entry.sessionKey, { by: jidDigits(ctx.sender), action: "sudo.add", target: digits });
    return ctx.reply(`✅ Successfully added +${digits} as a sudo user.`);
  },
});

register({
  pattern: "delsudo",
  alias: ["delowner", "deletesudo"],
  category: "owner",
  desc: "Remove a user's sudo access",
  permission: "owner",
  run: async (ctx) => {
    const digits = directTargetDigits(ctx);
    if (digits.length < 7 || digits.length > 16) {
      return ctx.reply("❌ Mention a user, reply to their message, or use .delsudo <international-number>.");
    }
    const state = getState(ctx.entry.sessionKey);
    if (!state.sudo.some((jid) => jidDigits(jid) === digits)) {
      return ctx.reply(`ℹ️ +${digits} is not in the sudo list.`);
    }
    saveState(ctx.entry.sessionKey, {
      ...state,
      sudo: state.sudo.filter((jid) => jidDigits(jid) !== digits),
    });
    audit(ctx.entry.sessionKey, { by: jidDigits(ctx.sender), action: "sudo.remove", target: digits });
    return ctx.reply(`✅ Removed sudo access from +${digits}.`);
  },
});

register({
  pattern: "listsudo",
  alias: ["listowner"],
  category: "owner",
  desc: "List all sudo users",
  permission: "owner",
  run: async (ctx) => {
    const state = getState(ctx.entry.sessionKey);
    const users = [...new Set(state.sudo.map(jidDigits).filter(Boolean))];
    if (!users.length) return ctx.reply("🛡️ No sudo users have been added yet.");
    return ctx.reply(`🛡️ *Sudo owners (${users.length})*\\n\\n${users.map((digits, i) => `${i + 1}. +${digits}`).join("\\n")}`);
  },
});

register({
  pattern: "pair",
  category: "access",
  desc: "Authorise someone to use the bot while private mode is on",
  usage: ".pair add <number> · .pair remove <number> · .pair list",
  permission: "everyone",
  run: async (ctx) => {
    const state = getState(ctx.entry.sessionKey);
    const sub = String(ctx.args[0] || "help").toLowerCase();

    // The target confirms from their own account — that message is the proof.
    if (sub === "confirm") {
      const digits = jidDigits(ctx.sender);
      if (!state.pending[digits]) {
        return ctx.reply("ℹ️ You have no pending request. Ask the bot owner to send you one.");
      }
      saveState(ctx.entry.sessionKey, {
        ...state,
        allowed: [...state.allowed.filter((jid) => jidDigits(jid) !== digits), `${digits}@s.whatsapp.net`],
        pending: Object.fromEntries(Object.entries(state.pending).filter(([key]) => key !== digits)),
      });
      audit(ctx.entry.sessionKey, { by: digits, action: "pair.confirmed", target: digits });
      const owner = `${jidDigits(ctx.entry.phone)}@s.whatsapp.net`;
      ctx.sock
        .sendMessage(owner, { text: `✅ +${digits} confirmed and can now use the bot in private mode.` })
        .catch(() => {});
      return ctx.reply("✅ Confirmed. You can use the bot in private mode now.");
    }

    if (!isOwner(ctx.entry, ctx.sender)) {
      return ctx.reply("❌ Only the bot owner can manage private-mode access.");
    }

    if (sub === "help") return ctx.reply(PAIR_HELP);

    if (sub === "list") {
      if (!state.allowed.length) return ctx.reply("🔐 Nobody is authorised yet. Add someone with *.pair add <number>*");
      const pending = Object.keys(state.pending);
      return ctx.reply(
        `🔐 *Authorised (${state.allowed.length})*\n\n${state.allowed.map((jid) => `• +${jidDigits(jid)}`).join("\n")}` +
          (pending.length ? `\n\n⏳ Awaiting confirmation: ${pending.map((n) => `+${n}`).join(", ")}` : ""),
      );
    }

    if (sub !== "add" && sub !== "remove") return ctx.reply(PAIR_HELP);

    const digits = numberFrom(ctx);
    if (!digits || digits.length < 7) {
      return ctx.reply("❌ Give a full international number, e.g. *.pair add 15551234567*");
    }
    if (digits === jidDigits(ctx.entry.phone)) return ctx.reply("ℹ️ That is the owner's own number.");

    if (sub === "remove") {
      if (!state.allowed.some((jid) => jidDigits(jid) === digits)) {
        return ctx.reply(`ℹ️ +${digits} is not authorised.`);
      }
      saveState(ctx.entry.sessionKey, {
        ...state,
        allowed: state.allowed.filter((jid) => jidDigits(jid) !== digits),
      });
      audit(ctx.entry.sessionKey, { by: jidDigits(ctx.sender), action: "pair.remove", target: digits });
      return ctx.reply(`✅ +${digits} can no longer use the bot in private mode.`);
    }

    const jid = `${digits}@s.whatsapp.net`;
    try {
      const [check] = await ctx.sock.onWhatsApp(jid);
      if (check && check.exists === false) return ctx.reply(`❌ +${digits} is not on WhatsApp.`);
    } catch {
      /* lookup is best-effort */
    }

    saveState(ctx.entry.sessionKey, {
      ...state,
      pending: { ...state.pending, [digits]: { by: jidDigits(ctx.sender), at: new Date().toISOString() } },
    });

    const delivered = await ctx.sock
      .sendMessage(jid, {
        text:
          `👋 *${ctx.menu?.botName || "JESUS-CRASH-V2"}* access request\n\n` +
          `${ctx.pushname} would like to allow you to use this bot in private mode.\n\n` +
          "Reply *.pair confirm* to accept. Ignore this message to refuse.",
      })
      .then(() => true)
      .catch(() => false);

    if (!delivered) {
      return ctx.reply(`❌ I could not message +${digits}. They need to message the bot first, then try again.`);
    }
    audit(ctx.entry.sessionKey, { by: jidDigits(ctx.sender), action: "pair.request", target: digits });
    return ctx.reply(`📨 Request sent to +${digits}. They must reply *.pair confirm* before access is granted.`);
  },
});