import { register } from "./registry.js";

function requireGroup(ctx) {
  if (!ctx.isGroup) {
    ctx.reply("❌ This command only works inside a group.");
    return false;
  }
  return true;
}

register({
  pattern: "groupinfo",
  alias: ["ginfo"],
  category: "group",
  desc: "Display group information",
  run: async (ctx) => {
    if (!requireGroup(ctx)) return;
    const meta = await ctx.sock.groupMetadata(ctx.from);
    const admins = meta.participants.filter((p) => p.admin).length;
    return ctx.reply(
      `👥 *${meta.subject}*\n\n` +
        `🆔 ${meta.id}\n` +
        `👤 Members: *${meta.participants.length}*\n` +
        `🛡️ Admins: *${admins}*\n` +
        `📅 Created: *${meta.creation ? new Date(meta.creation * 1000).toLocaleDateString("en-US") : "unknown"}*\n\n` +
        `${meta.desc ? `📝 ${meta.desc}` : ""}`.trim(),
    );
  },
});

register({
  pattern: "admins",
  alias: ["tagadmins"],
  category: "group",
  desc: "Display group administrators",
  run: async (ctx) => {
    if (!requireGroup(ctx)) return;
    const meta = await ctx.sock.groupMetadata(ctx.from);
    const admins = meta.participants.filter((p) => p.admin);
    if (!admins.length) return ctx.reply("No admins found in this group.");
    const list = admins
      .map((p, i) => `${i + 1}. @${String(p.id).split("@")[0]} ${p.admin === "superadmin" ? "👑" : "🛡️"}`)
      .join("\n");
    return ctx.sock.sendMessage(ctx.from, {
      text: `🛡️ *Group admins*\n\n${list}`,
      mentions: admins.map((p) => p.id),
    });
  },
});

register({
  pattern: "rules",
  category: "group",
  desc: "Display configured group rules",
  run: (ctx) => {
    const rules = ctx.menu?.groupRules || "No rules configured yet.";
    return ctx.reply(`📜 *Group rules*\n\n${rules}`);
  },
});