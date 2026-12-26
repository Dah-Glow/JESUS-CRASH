
import os from "node:os";
import { listCommands, register } from "./registry.js";
import { getMenuConfig } from "../lib/menu-store.js";

// =====================================================
// JESUS-CRASH-V2 — ADVANCED ANIMATED MENU SYSTEM
// Existing features preserved + new features added
// =====================================================

// ==================== SMALL CAPS ====================

const SMALL_CAPS = {
  a: "ᴀ", b: "ʙ", c: "ᴄ", d: "ᴅ", e: "ᴇ", f: "ғ", g: "ɢ", h: "ʜ",
  i: "ɪ", j: "ᴊ", k: "ᴋ", l: "ʟ", m: "ᴍ", n: "ɴ", o: "ᴏ", p: "ᴘ",
  q: "ǫ", r: "ʀ", s: "s", t: "ᴛ", u: "ᴜ", v: "ᴠ", w: "ᴡ", x: "x",
  y: "ʏ", z: "ᴢ",
};

function toSmallCaps(text) {
  return String(text || "")
    .split("")
    .map((ch) => SMALL_CAPS[ch.toLowerCase()] || ch)
    .join("");
}

// ==================== UTILITIES ====================

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function uptimeText() {
  const total = Math.floor(process.uptime());

  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;

  return `${h}h ${m}m ${s}s`;
}

function getDateTime(timeZone) {
  const now = new Date();
  const timezoneOptions = timeZone ? { timeZone } : {};

  try {
    return {
      date: new Intl.DateTimeFormat("en-US", {
        ...timezoneOptions,
        weekday: "short",
        month: "short",
        day: "2-digit",
        year: "numeric",
      }).format(now),

      time: new Intl.DateTimeFormat("en-US", {
        ...timezoneOptions,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      }).format(now),
    };
  } catch {
    return {
      date: now.toLocaleDateString("en-US"),
      time: now.toLocaleTimeString("en-US"),
    };
  }
}

function getGreeting(timeZone) {
  let hour = new Date().getHours();

  try {
    const options = {
      hour: "2-digit",
      hourCycle: "h23",
      ...(timeZone ? { timeZone } : {}),
    };

    const formattedHour = new Intl.DateTimeFormat(
      "en-US",
      options
    ).format(new Date());

    const parsedHour = Number(formattedHour);

    if (Number.isFinite(parsedHour)) {
      hour = parsedHour;
    }
  } catch {
    // Use server local time if timezone is invalid.
  }

  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";

  return "Good evening";
}

function progressBar(percent, width = 10) {
  const safePercent = Math.max(
    0,
    Math.min(100, Math.round(percent))
  );

  const filled = Math.round((safePercent / 100) * width);
  const empty = width - filled;

  return (
    "🟩".repeat(filled) +
    "⬜".repeat(empty) +
    ` ${safePercent}%`
  );
}

// ==================== DEFAULT AUDIO ====================

const DEFAULT_AUDIO = [
  "https://files.catbox.moe/3cj1e3.mp4",
  "https://files.catbox.moe/vq3odo.mp4",
  "https://files.catbox.moe/fo2kz0.mp4",
  "https://files.catbox.moe/31os2j.mp4",
  "https://files.catbox.moe/2auhjw.mp4",
  "https://files.catbox.moe/czk8mu.mp4",
];

// ==================== ORIGINAL LOADING STAGES ====================

const STAGES = [
  "⬜⬜⬜⬜⬜⬜⬜⬜⬜⬜  0%",
  "🟩⬜⬜⬜⬜⬜⬜⬜⬜⬜  10%",
  "🟩🟩⬜⬜⬜⬜⬜⬜⬜⬜  25%",
  "🟩🟩🟩🟩⬜⬜⬜⬜⬜⬜  50%",
  "🟩🟩🟩🟩🟩🟩⬜⬜⬜⬜  75%",
  "🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩  100%",
];

// ==================== NEW INTRO ANIMATION ====================

const INTRO_FRAMES = [
  {
    icon: "🌑",
    title: "INITIALIZING SYSTEM",
    detail: "Starting menu interface...",
    progress: 12,
  },
  {
    icon: "⚙️",
    title: "PREPARING COMMANDS",
    detail: "Loading available commands...",
    progress: 32,
  },
  {
    icon: "🧩",
    title: "ORGANIZING CATEGORIES",
    detail: "Preparing menu sections...",
    progress: 54,
  },
  {
    icon: "✨",
    title: "PREPARING INTERFACE",
    detail: "Building your menu display...",
    progress: 78,
  },
  {
    icon: "🚀",
    title: "FINALIZING",
    detail: "Everything is almost ready...",
    progress: 100,
  },
];

// ==================== SAFE PRESENCE ====================

async function setPresence(sock, state, jid) {
  try {
    if (typeof sock?.sendPresenceUpdate === "function") {
      await sock.sendPresenceUpdate(state, jid);
    }
  } catch {
    // Presence is optional.
  }
}

// ==================== MESSAGE ANIMATION ENGINE ====================

async function editOrSend(sock, jid, currentMessage, text, quoted) {
  // First attempt: edit the original message.
  if (currentMessage?.key) {
    try {
      await sock.sendMessage(jid, {
        text,
        edit: currentMessage.key,
      });

      return currentMessage;
    } catch {
      // Fall back to sending a replacement message.
    }
  }

  // Fallback for clients that do not support message editing.
  return sock.sendMessage(
    jid,
    { text },
    { quoted }
  );
}

// ==================== NEW PRE-MENU INTRO FUNCTION ====================

async function runMenuIntro({ ctx, menu, commands }) {
  // New intro can be disabled without removing the original loader.
  if (menu?.introEnabled === false) {
    return;
  }

  const botName = menu?.botName || "JESUS-CRASH-V2";
  const userName = ctx.pushname || "User";

  const categoryCount = new Set(
    commands.map((cmd) => cmd.category || "other")
  ).size;

  const configuredDelay = Number(menu?.introDelayMs);

  const frameDelay =
    Number.isFinite(configuredDelay) && configuredDelay > 0
      ? Math.max(100, Math.min(configuredDelay, 1500))
      : 350;

  let introMessage;

  // Show WhatsApp typing indicator.
  await setPresence(ctx.sock, "composing", ctx.from);

  for (let i = 0; i < INTRO_FRAMES.length; i += 1) {
    const frame = INTRO_FRAMES[i];

    let detail = frame.detail;

    if (i === 1) {
      detail = `${commands.length} installed command(s) ready`;
    }

    if (i === 2) {
      detail = `${categoryCount} menu categor${categoryCount === 1 ? "y" : "ies"} organized`;
    }

    const animationText = `╭───〔 ✦ ${botName} ✦ 〕───⬣
│ ${frame.icon} *${frame.title}*
│
│ ${detail}
│ 👤 User: *${userName}*
│
│ ${progressBar(frame.progress)}
╰──────────────⬣`;

    if (i === 0) {
      // Send initial intro message.
      introMessage = await ctx.sock.sendMessage(
        ctx.from,
        { text: animationText },
        { quoted: ctx.msg }
      );
    } else {
      // Animate the same message.
      introMessage = await editOrSend(
        ctx.sock,
        ctx.from,
        introMessage,
        animationText,
        ctx.msg
      );
    }

    if (i < INTRO_FRAMES.length - 1) {
      await sleep(frameDelay);
    }
  }
}

// ==================== MENU BUILDER ====================

function buildMenuText({ menu, commands, ctx }) {
  const botName = menu?.botName || "JESUS-CRASH-V2";
  const ownerName = menu?.ownerName || "Owner";
  const prefix = menu?.prefix || ".";

  const hidden = new Set(
    Array.isArray(menu?.hiddenCommands)
      ? menu.hiddenCommands
      : []
  );

  const availableCommands = Array.isArray(commands)
    ? commands
    : [];

  const visible = availableCommands.filter(
    (cmd) =>
      cmd.enabled !== false &&
      !hidden.has(cmd.name)
  );

  // ==================== COMMAND CATEGORIES ====================

  const grouped = {};

  for (const cmd of visible) {
    const key = (cmd.category || "other").toUpperCase();

    if (!grouped[key]) {
      grouped[key] = [];
    }

    grouped[key].push(cmd);
  }

  // ==================== SYSTEM INFORMATION ====================

  const memory = process.memoryUsage();

  const heapUsage = (
    memory.heapUsed / 1024 / 1024
  ).toFixed(1);

  const rssUsage = (
    memory.rss / 1024 / 1024
  ).toFixed(1);

  const totalRam = (
    os.totalmem() / 1024 / 1024
  ).toFixed(0);

  const cpuCount = os.cpus()?.length || 0;

  const platform = `${os.platform()}/${os.arch()}`;

  const dateTime = getDateTime(menu?.timeZone);

  const greeting = getGreeting(menu?.timeZone);

  const categoryCount = Object.keys(grouped).length;

  // ==================== ORIGINAL HEADER + NEW DETAILS ====================

  let text = `╭───〔 *${botName} * 〕───⬣
│ 🤖 Bot de: *${ownerName}*
│ 💬 User: *${ctx.pushname || "User"}*
│ 👋 ${greeting}!
│ ⏱️ Uptime: *${uptimeText()}*
│ 📅 Date: *${dateTime.date}*
│ 🕒 Time: *${dateTime.time}*
│ ⏺️ Mode: *${menu?.mode || "default"}*
│ 🛠️ RAM: *${rssUsage}MB RSS / ${heapUsage}MB Heap*
│ 💽 System RAM: *${totalRam}MB*
│ 🖥️ Runtime: *Node ${process.version}*
│ ⚙️ Platform: *${platform}*
│ 🔧 CPU Cores: *${cpuCount}*
│ 📚 Commands: *${visible.length}*
│ 🌐 Categories: *${categoryCount}*
│ 🔰 Prefix: *${prefix}*
╰──────────────⬣`;

  // ==================== ORIGINAL COMMAND LIST ====================

  for (const key of Object.keys(grouped).sort()) {
    text += `\n\n╔═══❖•ೋ 🌐 *${key}* ೋ•❖═══╗`;

    grouped[key]
      .sort((a, b) =>
        String(a.name).localeCompare(String(b.name))
      )
      .forEach((cmd) => {
        text += `\n║ ➤ ${prefix}${toSmallCaps(cmd.name)}`;
      });

    text += `\n╚════════════════════╝`;
  }

  // ==================== EMPTY COMMAND FALLBACK ====================

  if (visible.length === 0) {
    text += "\n\n│ ⚠️ No commands are currently available.";
  }

  // ==================== ORIGINAL FOOTER ====================

  text += `\n\n${menu?.footer || "🔋 Powered by JESUS-CRASH-V2"}`;

  return text.trim();
}

// ==================== INSTALLED COMMAND FILTER ====================

// The menu lists what is actually installed and enabled — never placeholders.
function installedCommands(commands, menu) {
  const catalogue = new Map(
    (Array.isArray(commands) ? commands : []).map(
      (cmd) => [cmd.name, cmd]
    )
  );

  const hidden = new Set(
    Array.isArray(menu?.hiddenCommands)
      ? menu.hiddenCommands
      : []
  );

  return listCommands()
    .filter((cmd) => !hidden.has(cmd.name))
    .filter(
      (cmd) => catalogue.get(cmd.name)?.enabled !== false
    )
    .map((cmd) => ({
      ...cmd,
      category:
        catalogue.get(cmd.name)?.category || cmd.category,
    }));
}

// ==================== REGISTER MENU COMMAND ====================

register({
  pattern: "menu",
  alias: ["allmenu", "jesus"],
  category: "menu",
  desc: "Show the animated bot menu",

  run: async (ctx) => {
    const { menu, commands } = getMenuConfig();

    // =================================================
    // 1. ORIGINAL MESSAGE REACTION — PRESERVED
    // =================================================

    try {
      await ctx.sock.sendMessage(ctx.from, {
        react: {
          text: "📜",
          key: ctx.msg.key,
        },
      });
    } catch {
      // Reactions are cosmetic.
    }

    // =================================================
    // 2. GET ACTUALLY INSTALLED COMMANDS
    // =================================================

    const activeCommands = installedCommands(
      commands,
      menu
    );

    // =================================================
    // 3. NEW ANIMATED INTRO BEFORE MENU — ADDED
    // =================================================

    try {
      await runMenuIntro({
        ctx,
        menu,
        commands: activeCommands,
      });
    } catch {
      // Intro failure must never prevent the menu.
    }

    // =================================================
    // 4. ORIGINAL LOADING ANIMATION — PRESERVED
    // =================================================

    let loading;

    try {
      await setPresence(
        ctx.sock,
        "composing",
        ctx.from
      );

      loading = await ctx.sock.sendMessage(
        ctx.from,
        {
          text: `🖤 Loading...\n${STAGES[0]}`,
        },
        {
          quoted: ctx.msg,
        }
      );

      for (let i = 1; i < STAGES.length; i += 1) {
        await sleep(500);

        loading = await editOrSend(
          ctx.sock,
          ctx.from,
          loading,
          `🖤 Loading...\n${STAGES[i]}`,
          ctx.msg
        );
      }

      await sleep(700);

      loading = await editOrSend(
        ctx.sock,
        ctx.from,
        loading,
        "✅ Loading complete! Preparing menu...",
        ctx.msg
      );
    } catch {
      // Loading animation is best-effort.
    }

    // Stop the typing indicator before delivering the menu.
    await setPresence(
      ctx.sock,
      "paused",
      ctx.from
    );

    // =================================================
    // 5. ORIGINAL MENU BUILDER — PRESERVED + IMPROVED
    // =================================================

    const body = buildMenuText({
      menu,
      commands: activeCommands,
      ctx,
    });

    // =================================================
    // 6. ORIGINAL MENU IMAGE / TEXT DELIVERY — PRESERVED
    // =================================================

    if (menu?.imageUrl) {
      await ctx.sock.sendMessage(
        ctx.from,
        {
          image: {
            url: menu.imageUrl,
          },
          caption: body,
        },
        {
          quoted: ctx.msg,
        }
      );
    } else {
      await ctx.sock.sendMessage(
        ctx.from,
        {
          text: body,
        },
        {
          quoted: ctx.msg,
        }
      );
    }

    // =================================================
    // 7. ORIGINAL RANDOM VOICE NOTE — PRESERVED
    // =================================================

    const audioList =
      Array.isArray(menu?.menuAudioUrls) &&
      menu.menuAudioUrls.length
        ? menu.menuAudioUrls
        : DEFAULT_AUDIO;

    const audio =
      audioList[
        Math.floor(Math.random() * audioList.length)
      ];

    try {
      await ctx.sock.sendMessage(
        ctx.from,
        {
          audio: {
            url: audio,
          },
          mimetype: "audio/mp4",
          ptt: true,
        },
        {
          quoted: ctx.msg,
        }
      );
    } catch {
      // Audio is optional.
    }

    // =================================================
    // 8. FINISH
    // =================================================

    return null;
  },
});
