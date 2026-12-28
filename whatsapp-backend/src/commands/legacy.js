import { register } from "./registry.js";
import { getState, patchState } from "../lib/bot-state.js";
import { saveMenuConfig, getMenuConfig } from "../lib/menu-store.js";
import { sessions } from "../store.js";
import ytdl from "ytdl-core";
import ytSearch from "yt-search";

async function runConfiguredAi(ctx) {
  const text = requireText(ctx, "a question");
  if (!text) return null;
  const { generateAiReply } = await import("../lib/ai-engine.js");
  const answer = await generateAiReply({
    sessionKey: ctx.entry.sessionKey,
    chatId: ctx.from,
    text,
    pushname: ctx.pushname,
  });
  if (!answer) return ctx.reply("❌ AI is not enabled or no provider is configured.");
  return ctx.reply(answer);
}

async function resolveYouTube(ctx) {
  const query = requireText(ctx, "a YouTube URL or search");
  if (!query) return null;
  if (ytdl.validateURL(query)) return ytdl.getInfo(query).then((info) => ({ info, url: query }));
  const results = await ytSearch(query);
  const video = results.videos?.[0];
  if (!video?.url) throw new Error("No YouTube results found");
  return { info: await ytdl.getInfo(video.url), url: video.url };
}

function requireText(ctx, label) {
  const text = String(ctx.text || "").trim();
  if (!text) {
    ctx.reply(`❌ Provide text for ${label}.`);
    return null;
  }

  register({
    pattern: "openai",
    alias: ["chatgpt", "gpt3", "opengpt"],
    category: "ai",
    desc: "Ask the configured AI assistant",
    usage: ".openai <question>",
    permission: "everyone",
    run: runConfiguredAi,
  });

  register({
    pattern: "deepseek",
    alias: ["seekai", "deep"],
    category: "ai",
    desc: "Ask the configured AI assistant",
    usage: ".deepseek <question>",
    permission: "everyone",
    run: runConfiguredAi,
  });

  register({
    pattern: "metaai",
    alias: ["xeon"],
    category: "ai",
    desc: "Ask the configured AI assistant",
    usage: ".metaai <question>",
    permission: "everyone",
    run: runConfiguredAi,
  });

  register({
    pattern: "play",
    alias: ["mp3", "ytmp3"],
    category: "download",
    desc: "Search YouTube and send an audio result",
    usage: ".play <search or YouTube URL>",
    permission: "everyone",
    run: async (ctx) => {
      try {
        const resolved = await resolveYouTube(ctx);
        if (!resolved) return null;
        const format = ytdl.chooseFormat(resolved.info.formats, { quality: "highestaudio", filter: "audioonly" });
        if (!format?.url) throw new Error("No downloadable audio format");
        await ctx.sock.sendMessage(ctx.from, {
          audio: { url: format.url },
          mimetype: "audio/mpeg",
        }, { quoted: ctx.msg });
        return ctx.reply(`🎵 *${resolved.info.videoDetails.title}*`);
      } catch (error) {
        return ctx.reply(`❌ YouTube download failed: ${String(error?.message || error).slice(0, 180)}`);
      }
    },
  });

  register({
    pattern: "song",
    alias: ["mp4", "video", "play3"],
    category: "download",
    desc: "Search YouTube and send a video result",
    usage: ".song <search or YouTube URL>",
    permission: "everyone",
    run: async (ctx) => {
      try {
        const resolved = await resolveYouTube(ctx);
        if (!resolved) return null;
        const format = ytdl.chooseFormat(resolved.info.formats, { quality: "highestvideo", filter: "audioandvideo" });
        if (!format?.url) throw new Error("No downloadable video format");
        await ctx.sock.sendMessage(ctx.from, {
          video: { url: format.url },
          caption: `🎬 *${resolved.info.videoDetails.title}*`,
        }, { quoted: ctx.msg });
        return null;
      } catch (error) {
        return ctx.reply(`❌ YouTube download failed: ${String(error?.message || error).slice(0, 180)}`);
      }
    },
  });
  return text;
}

register({
  pattern: "repo",
  alias: ["repository", "github"],
  category: "general",
  desc: "Show the official JESUS-CRASH repository",
  usage: ".repo",
  permission: "everyone",
  run: (ctx) => ctx.reply("🔗 *JESUS-CRASH-V2*\nhttps://github.com/Dah-Glow/JESUS-CRASH"),
});

register({
  pattern: "technologia",
  alias: ["tech"],
  category: "general",
  desc: "Show a short project technology summary",
  usage: ".technologia",
  permission: "everyone",
  run: (ctx) => ctx.reply("⚙️ *JESUS-CRASH-V2*\nNode.js · Baileys 7 · Express · persistent SQLite auth"),
});

register({
  pattern: "tourl",
  alias: ["link"],
  category: "tools",
  desc: "Validate or normalize a URL",
  usage: ".tourl <url>",
  permission: "everyone",
  run: (ctx) => {
    const input = requireText(ctx, "a URL");
    if (!input) return null;
    try {
      const url = new URL(input);
      if (!["http:", "https:"].includes(url.protocol)) throw new Error("Unsupported protocol");
      return ctx.reply(`🔗 ${url.toString()}`);
    } catch {
      return ctx.reply("❌ Enter a valid http:// or https:// URL.");
    }
  },
});

register({
  pattern: "fancy",
  alias: ["stylish"],
  category: "text",
  desc: "Convert text into fancy Unicode text",
  usage: ".fancy <text>",
  permission: "everyone",
  run: (ctx) => {
    const text = requireText(ctx, "text");
    if (!text) return null;
    const fancy = text.replace(/[a-z]/g, (letter) => String.fromCodePoint(letter.charCodeAt(0) - 97 + 0x1D4D0))
      .replace(/[A-Z]/g, (letter) => String.fromCodePoint(letter.charCodeAt(0) - 65 + 0x1D4D0));
    return ctx.reply(`✨ ${fancy}`);
  },
});

register({
  pattern: "gjid",
  alias: ["groupjid", "chatid"],
  category: "group",
  desc: "Show the current chat JID",
  usage: ".gjid",
  permission: "everyone",
  run: (ctx) => ctx.reply(`🆔 ${ctx.from}`),
});

register({
  pattern: "mute",
  alias: ["closegroup"],
  category: "group",
  desc: "Mute the group so only admins can send",
  usage: ".mute",
  permission: "sudo",
  run: async (ctx) => {
    if (!ctx.isGroup) return ctx.reply("❌ This command only works inside a group.");
    await ctx.sock.groupSettingUpdate(ctx.from, "announcement");
    return ctx.reply("🔇 Group muted. Only admins can send messages.");
  },
});

register({
  pattern: "open",
  alias: ["opengroup"],
  category: "group",
  desc: "Open the group to all participants",
  usage: ".open",
  permission: "sudo",
  run: async (ctx) => {
    if (!ctx.isGroup) return ctx.reply("❌ This command only works inside a group.");
    await ctx.sock.groupSettingUpdate(ctx.from, "not_announcement");
    return ctx.reply("🔊 Group opened to all participants.");
  },
});

register({
  pattern: "end",
  alias: ["kickall"],
  category: "group",
  desc: "Remove every non-admin participant",
  usage: ".end",
  permission: "owner",
  run: async (ctx) => {
    if (!ctx.isGroup) return ctx.reply("❌ This command only works inside a group.");
    const meta = await ctx.sock.groupMetadata(ctx.from);
    const targets = meta.participants
      .filter((participant) => !participant.admin)
      .map((participant) => participant.id);
    if (!targets.length) return ctx.reply("No removable participants found.");
    await ctx.sock.groupParticipantsUpdate(ctx.from, targets, "remove");
    return ctx.reply(`✅ Removed ${targets.length} participant(s).`);
  },
});

register({
  pattern: "block",
  category: "owner",
  desc: "Block a WhatsApp user",
  usage: ".block <number>",
  permission: "owner",
  run: async (ctx) => {
    const target = ctx.quotedContext?.participantAlt || ctx.quotedContext?.participant ||
      String(ctx.args[0] || "").replace(/\D/g, "");
    if (!target) return ctx.reply("❌ Mention or specify the user to block.");
    const jid = String(target).includes("@") ? target : `${target}@s.whatsapp.net`;
    await ctx.sock.updateBlockStatus(jid, "block");
    return ctx.reply("🚫 User blocked.");
  },
});

register({
  pattern: "unblock",
  category: "owner",
  desc: "Unblock a WhatsApp user",
  usage: ".unblock <number>",
  permission: "owner",
  run: async (ctx) => {
    const target = ctx.quotedContext?.participantAlt || ctx.quotedContext?.participant ||
      String(ctx.args[0] || "").replace(/\D/g, "");
    if (!target) return ctx.reply("❌ Mention or specify the user to unblock.");
    const jid = String(target).includes("@") ? target : `${target}@s.whatsapp.net`;
    await ctx.sock.updateBlockStatus(jid, "unblock");
    return ctx.reply("🔓 User unblocked.");
  },
});

register({
  pattern: "broadcast",
  category: "owner",
  desc: "Send owner text to every connected session",
  usage: ".broadcast <text>",
  permission: "owner",
  run: async (ctx) => {
    const text = requireText(ctx, "a broadcast message");
    if (!text) return null;
    let sent = 0;
    for (const entry of sessions.values()) {
      if (entry.sock && entry.phone) {
        try {
          await entry.sock.sendMessage(`${String(entry.phone).replace(/\D/g, "")}@s.whatsapp.net`, { text });
          sent += 1;
        } catch {
          // Continue with other sessions; one failure must not hide the others.
        }
      }
    }
    return ctx.reply(`📢 Broadcast completed for ${sent} connected session(s).`);
  },
});

register({
  pattern: "setbotname",
  category: "owner",
  desc: "Change the configured bot name",
  usage: ".setbotname <name>",
  permission: "owner",
  run: (ctx) => {
    const value = requireText(ctx, "a bot name");
    if (!value) return null;
    const current = getMenuConfig();
    saveMenuConfig({ menu: { ...current.menu, botName: value.slice(0, 80) }, commands: current.commands });
    return ctx.reply(`✅ Bot name changed to *${value.slice(0, 80)}*.`);
  },
});

register({
  pattern: "setownername",
  category: "owner",
  desc: "Change the configured owner display name",
  usage: ".setownername <name>",
  permission: "owner",
  run: (ctx) => {
    const value = requireText(ctx, "an owner name");
    if (!value) return null;
    const current = getMenuConfig();
    saveMenuConfig({ menu: { ...current.menu, ownerName: value.slice(0, 80) }, commands: current.commands });
    return ctx.reply(`✅ Owner name changed to *${value.slice(0, 80)}*.`);
  },
});

register({
  pattern: "setprefix",
  category: "owner",
  desc: "Change the command prefix",
  usage: ".setprefix <prefix>",
  permission: "owner",
  run: (ctx) => {
    const value = String(ctx.args[0] || "").trim();
    if (!value || value.length > 3) return ctx.reply("❌ Use a prefix of 1 to 3 characters.");
    const current = getMenuConfig();
    saveMenuConfig({ menu: { ...current.menu, prefix: value }, commands: current.commands });
    return ctx.reply(`✅ Command prefix changed to *${value}*.`);
  },
});

register({
  pattern: "welcome",
  alias: ["goodbye"],
  category: "group",
  desc: "Show or update the configured group welcome or goodbye message",
  usage: ".welcome <text>",
  permission: "sudo",
  run: (ctx) => {
    if (!ctx.isGroup) return ctx.reply("❌ This command only works inside a group.");
    if (!ctx.text.trim()) return ctx.reply("ℹ️ Welcome/goodbye commands are configured from the owner dashboard.");
    return ctx.reply("ℹ️ Persistent per-group welcome text is not configured for this session.");
  },
});

register({
  pattern: "antidelete",
  category: "automation",
  desc: "Toggle anti-delete handling",
  usage: ".antidelete on | off | status",
  permission: "sudo",
  run: (ctx) => {
    const action = String(ctx.args[0] || "status").toLowerCase();
    const state = getState(ctx.entry.sessionKey);
    if (action === "status") return ctx.reply(`⚙️ Anti-delete is *${state.automations.antiDelete ? "ON" : "OFF"}*.`);
    if (!["on", "off", "enable", "disable"].includes(action)) return ctx.reply("Usage: .antidelete on | off | status");
    const next = patchState(ctx.entry.sessionKey, { automations: { antiDelete: ["on", "enable"].includes(action) } });
    return ctx.reply(`✅ Anti-delete turned *${next.automations.antiDelete ? "ON" : "OFF"}*.`);
  },
});

register({
  pattern: "antistatus",
  alias: ["autostatusreact"],
  category: "automation",
  desc: "Toggle automatic status reactions",
  usage: ".antistatus on | off | status",
  permission: "sudo",
  run: (ctx) => {
    const action = String(ctx.args[0] || "status").toLowerCase();
    const state = getState(ctx.entry.sessionKey);
    if (action === "status") return ctx.reply(`⚙️ Auto-status reactions are *${state.automations.autostatusReact ? "ON" : "OFF"}*.`);
    if (!["on", "off", "enable", "disable"].includes(action)) return ctx.reply("Usage: .antistatus on | off | status");
    const next = patchState(ctx.entry.sessionKey, { automations: { autostatusReact: ["on", "enable"].includes(action) } });
    return ctx.reply(`✅ Auto-status reactions turned *${next.automations.autostatusReact ? "ON" : "OFF"}*.`);
  },
});
