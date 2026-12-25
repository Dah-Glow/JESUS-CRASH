import os from "node:os";
import { listCommands, register } from "./registry.js";
import { getMenuConfig } from "../lib/menu-store.js";

const SMALL_CAPS = {
  a: "ᴀ", b: "ʙ", c: "ᴄ", d: "ᴅ", e: "ᴇ", f: "ғ", g: "ɢ", h: "ʜ", i: "ɪ", j: "ᴊ", k: "ᴋ", l: "ʟ",
  m: "ᴍ", n: "ɴ", o: "ᴏ", p: "ᴘ", q: "ǫ", r: "ʀ", s: "s", t: "ᴛ", u: "ᴜ", v: "ᴠ", w: "ᴡ", x: "x",
  y: "ʏ", z: "ᴢ",
};

function toSmallCaps(text) {
  return String(text || "")
    .split("")
    .map((ch) => SMALL_CAPS[ch.toLowerCase()] || ch)
    .join("");
}

function uptimeText() {
  const total = Math.floor(process.uptime());
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}h ${m}m ${s}s`;
}

const DEFAULT_AUDIO = [
  "https://files.catbox.moe/3cj1e3.mp4",
  "https://files.catbox.moe/vq3odo.mp4",
  "https://files.catbox.moe/fo2kz0.mp4",
  "https://files.catbox.moe/31os2j.mp4",
  "https://files.catbox.moe/2auhjw.mp4",
  "https://files.catbox.moe/czk8mu.mp4",
];

const STAGES = [
  "⬜⬜⬜⬜⬜⬜⬜⬜⬜⬜  0%",
  "🟩⬜⬜⬜⬜⬜⬜⬜⬜⬜  10%",
  "🟩🟩⬜⬜⬜⬜⬜⬜⬜⬜  25%",
  "🟩🟩🟩🟩⬜⬜⬜⬜⬜⬜  50%",
  "🟩🟩🟩🟩🟩🟩⬜⬜⬜⬜  75%",
  "🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩  100%",
];

function buildMenuText({ menu, commands, ctx }) {
  const botName = menu?.botName || "JESUS-CRASH-V2 Bot";
  const ownerName = menu?.ownerName || "Owner";
  const prefix = menu?.prefix || ".";
  const hidden = menu?.hiddenCommands || [];

  const visible = commands.filter((c) => c.enabled !== false && !hidden.includes(c.name));
  const grouped = {};
  for (const cmd of visible) {
    const key = (cmd.category || "other").toUpperCase();
    (grouped[key] ||= []).push(cmd);
  }

  const ramUsage = (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1);
  const totalRam = (os.totalmem() / 1024 / 1024).toFixed(0);

  let text = `╭───〔 *${botName} MENU* 〕───⬣
│ 🤖 Bot de: *${ownerName}*
│ 💬 User: *${ctx.pushname || "User"}*
│ ⏱️ Uptime: *${uptimeText()}*
│ ⏺️ Mode: *default*
│ 🛠️ RAM: *${ramUsage}MB / ${totalRam}MB*
│ 🔰 Prefix: *${prefix}*
╰──────────────⬣`;

  for (const key of Object.keys(grouped).sort()) {
    text += `\n\n╔═══❖•ೋ 🌐 *${key} MENU* ೋ•❖═══╗`;
    grouped[key]
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((cmd) => {
        text += `\n║ ➤ ${prefix}${toSmallCaps(cmd.name)}`;
      });
    text += `\n╚════════════════════╝`;
  }

  text += `\n\n${menu?.footer || "🔋 Powered by JESUS-CRASH-V2"}`;
  return text.trim();
}

// The menu lists what is actually installed and enabled — never placeholders.
function installedCommands(commands, menu) {
  const catalogue = new Map((commands || []).map((cmd) => [cmd.name, cmd]));
  const hidden = menu?.hiddenCommands || [];
  return listCommands()
    .filter((cmd) => !hidden.includes(cmd.name))
    .filter((cmd) => catalogue.get(cmd.name)?.enabled !== false)
    .map((cmd) => ({ ...cmd, category: catalogue.get(cmd.name)?.category || cmd.category }));
}

register({
  pattern: "menu",
  alias: ["allmenu", "jesus"],
  category: "menu",
  desc: "Show the published bot menu",
  run: async (ctx) => {
    const { menu, commands } = getMenuConfig();

    // Optional owner-only mode, configurable by the operator.
    if (menu?.menuOwnerOnly && !ctx.isOwner) {
      return ctx.reply("❌ This command is for the bot *owner only*.");
    }

    // 1. React to the triggering message.
    try {
      await ctx.sock.sendMessage(ctx.from, { react: { text: "📜", key: ctx.msg.key } });
    } catch {
      /* reactions are cosmetic */
    }

    // 2. Animated loading message.
    let loading;
    try {
      loading = await ctx.sock.sendMessage(ctx.from, { text: `🖤 Loading...\n${STAGES[0]}` }, { quoted: ctx.msg });
      for (let i = 1; i < STAGES.length; i += 1) {
        await new Promise((r) => setTimeout(r, 500));
        await ctx.sock.sendMessage(ctx.from, { edit: loading.key, text: `🖤 Loading...\n${STAGES[i]}` });
      }
      await new Promise((r) => setTimeout(r, 700));
      await ctx.sock.sendMessage(ctx.from, { edit: loading.key, text: "✅ Loading complete! Preparing menu..." });
    } catch {
      /* editing is best-effort on older clients */
    }

    // 3. The menu itself — with the configured image when present.
    const body = buildMenuText({ menu, commands: installedCommands(commands, menu), ctx });
    if (menu?.imageUrl) {
      await ctx.sock.sendMessage(ctx.from, { image: { url: menu.imageUrl }, caption: body }, { quoted: ctx.msg });
    } else {
      await ctx.sock.sendMessage(ctx.from, { text: body }, { quoted: ctx.msg });
    }

    // 4. A short voice note after the menu.
    const audioList = Array.isArray(menu?.menuAudioUrls) && menu.menuAudioUrls.length ? menu.menuAudioUrls : DEFAULT_AUDIO;
    const audio = audioList[Math.floor(Math.random() * audioList.length)];
    try {
      await ctx.sock.sendMessage(ctx.from, { audio: { url: audio }, mimetype: "audio/mp4", ptt: true }, { quoted: ctx.msg });
    } catch {
      /* audio is optional */
    }
    return null;
  },
});