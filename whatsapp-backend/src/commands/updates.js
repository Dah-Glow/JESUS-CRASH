import { register } from "./registry.js";
import { checkForUpdates, getOverview } from "../lib/update-manager.js";

function overviewText(overview, prefix) {
  const { settings, counts, changes, checkedAt, repo, branch } = overview;
  const lines = [
    "🛠️ *JESUS-CRASH-V2 — command updates*",
    `Repo: ${repo}@${branch}`,
    `Last check: ${checkedAt ? new Date(checkedAt).toISOString().replace("T", " ").slice(0, 16) + " UTC" : "never"}`,
    settings.lastCheckOk === false ? `Last error: ${settings.lastError || "unknown"}` : "",
    "",
    `New: *${counts.added}*  ·  Modified: *${counts.modified}*  ·  Removed: *${counts.removed}*`,
    `Auto-check: ${settings.enabled ? `every ${settings.intervalHours}h` : "off"}`,
  ].filter(Boolean);

  if (changes.length) {
    lines.push("");
    for (const change of changes.slice(0, 10)) {
      const flag = change.analysis?.activatable ? "✅" : "📄";
      lines.push(`${flag} ${change.file} — ${change.status}${change.shortSha ? ` @${change.shortSha}` : ""}`);
    }
    if (changes.length > 10) lines.push(`…and ${changes.length - 10} more`);
    lines.push("");
    lines.push("Approve or reject each one in the dashboard → Admin → GitHub Updates.");
  } else {
    lines.push("");
    lines.push("✅ Nothing pending. Every command in the repository is already known.");
  }

  lines.push("");
  lines.push(`Run ${prefix}updates check to look for changes now.`);
  return lines.join("\n");
}

register({
  pattern: "updates",
  alias: ["updatecheck", "update"],
  category: "tools",
  permission: "owner",
  desc: "Check the command repository for new or changed commands",
  run: async (ctx) => {
    const sub = (ctx.args[0] || "").toLowerCase();

    if (sub === "check") {
      await ctx.reply("🔎 Checking the command repository…");
      const result = await checkForUpdates({ trigger: "command" });
      if (!result.ok) return ctx.reply(`⚠️ Check failed: ${result.error}`);
      if (!result.counts.added && !result.counts.modified && !result.counts.removed) {
        return ctx.reply(`✅ No changes — all ${result.total} command files are already known.`);
      }
      return ctx.reply(overviewText(getOverview(), ctx.prefix));
    }

    return ctx.reply(overviewText(getOverview(), ctx.prefix));
  },
});