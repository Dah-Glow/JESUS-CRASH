import os from "node:os";
import { register, listCommands } from "./registry.js";
import { getMenuConfig } from "../lib/menu-store.js";

// =====================================================
// JESUS-CRASH-V2 — GENERAL / UTILITY / SEARCH COMMANDS
// Preserves the original commands and adds new tools.
// =====================================================

const QUOTES = [
  "Discipline is choosing between what you want now and what you want most.",
  "Small steps every day build the life you keep.",
  "You do not rise to the level of your goals, you fall to the level of your systems.",
  "The work you avoid today becomes the pressure you feel tomorrow.",
  "Consistency beats intensity — every single time.",
  "Your future is shaped by what you practice today.",
  "Do it with focus, or do it again tomorrow.",
  "A slow step forward is still progress.",
  "Your habits introduce you before your words do.",
  "Stay patient. Results need time to become visible.",
];

const JOKES = [
  "Why did the developer go broke? Because they used up all their cache.",
  "I told my computer I needed a break, and it said: no problem, I'll go to sleep.",
  "Why do programmers prefer dark mode? Because light attracts bugs.",
  "A SQL query walks into a bar, approaches two tables and asks: may I join you?",
  "I would tell you a UDP joke, but you might not get it.",
  "Why was the JavaScript developer sad? They did not know how to null their feelings.",
  "Why did the function break up with the loop? It needed space to return.",
  "There are 10 kinds of people: those who understand binary and those who do not.",
];

const FACTS = [
  "Honey can remain edible for an exceptionally long time when sealed and stored correctly.",
  "A day on Venus is longer than a year on Venus.",
  "Octopuses have three hearts and blue blood.",
  "Bananas are berries, but strawberries are not botanical berries.",
  "The first computer bug was a literal moth, found in 1947.",
  "A group of flamingos is commonly called a flamboyance.",
  "The Eiffel Tower can become slightly taller in hot weather because metal expands.",
  "Sharks are older than trees in Earth's evolutionary history.",
];

const MOTIVATION = [
  "Start where you are. Use what you have. Do what you can — then repeat tomorrow.",
  "Nobody feels ready. The prepared ones simply started earlier.",
  "Your community grows one helpful reply at a time.",
  "Progress is quiet. Keep going even when nobody claps.",
  "You do not need a perfect plan. You need a first consistent step.",
  "Do not compare your chapter one to somebody else's chapter twenty.",
  "Protect your focus. Not every notification deserves your attention.",
];

const EIGHT_BALL = [
  "It is certain.",
  "Without a doubt.",
  "Most likely.",
  "The signs point to yes.",
  "Ask again later.",
  "Better not tell you now.",
  "Do not count on it.",
  "Very doubtful.",
  "The answer is unclear right now.",
  "Absolutely not.",
];

const EMOJIS = ["🔥", "✨", "⚡", "💎", "🚀", "🌙", "🦋", "🎯", "👑", "🖤", "💫", "🌟"];
const RPS = ["rock", "paper", "scissors"];

const CHARACTER_ART = [
  "         .----.",
  "        / .--. \\",
  "       / /    \\ ",
  "       | |    | |",
  "       | |.-. | |",
  "      /  '---'  \\",
  "     /  JESUS   \\",
  "    |  CRASH V2  |",
  "    |  [• •]     |",
  "    |     ^      |",
  "     \\  '---'  /",
  "      '------'",
];

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function getMenu() {
  try {
    return getMenuConfig()?.menu || {};
  } catch {
    return {};
  }
}

function uptimeText(seconds = process.uptime()) {
  const total = Math.max(0, Math.floor(seconds));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${d ? `${d}d ` : ""}${h}h ${m}m ${s}s`;
}

function mb(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatDateTime(kind) {
  const menu = getMenu();
  const timeZone = menu?.timeZone;
  const date = new Date();
  const options = kind === "date"
    ? { weekday: "long", year: "numeric", month: "long", day: "numeric" }
    : { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true };

  try {
    return new Intl.DateTimeFormat("en-US", {
      ...options,
      ...(timeZone ? { timeZone } : {}),
    }).format(date);
  } catch {
    return kind === "date" ? date.toDateString() : date.toLocaleTimeString("en-US");
  }
}

function panel(title, body, icon = "🤖") {
  const menu = getMenu();
  const botName = menu?.botName || "JESUS-CRASH-V2";
  const safeBody = String(body ?? "").trim();
  return `╭━━━〔 ${icon} ${title} 〕━━━╮\n${safeBody}\n╰════════〔 ${botName} 〕════════╝`;
}

function replyPanel(ctx, title, body, icon = "🤖") {
  return ctx.reply(panel(title, body, icon));
}

function getMessageText(ctx) {
  const message = ctx?.msg?.message || {};
  return (
    message.conversation ||
    message.extendedTextMessage?.text ||
    message.imageMessage?.caption ||
    message.videoMessage?.caption ||
    message.documentMessage?.caption ||
    ""
  );
}

function getArgs(ctx) {
  const candidates = [ctx?.args, ctx?.query, ctx?.text, ctx?.body, getMessageText(ctx)];
  let raw = "";

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      raw = candidate.trim();
      break;
    }
    if (Array.isArray(candidate) && candidate.length) {
      raw = candidate.join(" ").trim();
      break;
    }
  }

  if (!raw) return "";

  // If the framework provides the entire incoming message instead of parsed args,
  // remove the command token but keep everything after it.
  const prefix = String(ctx?.prefix || ".");
  if (raw.startsWith(prefix)) {
    return raw.replace(/^\S+\s*/, "").trim();
  }
  return raw;
}

function getVisibleCommands() {
  const menu = getMenu();
  const hidden = new Set(Array.isArray(menu?.hiddenCommands) ? menu.hiddenCommands : []);
  return listCommands().filter((command) => command.enabled !== false && !hidden.has(command.name));
}

function systemSnapshot() {
  const memory = process.memoryUsage();
  const cpus = os.cpus();
  const parallelism = typeof os.availableParallelism === "function"
    ? os.availableParallelism()
    : (cpus.length || 1);

  return {
    memory,
    cpus,
    parallelism,
    totalMemory: os.totalmem(),
    freeMemory: os.freemem(),
    systemUptime: os.uptime(),
  };
}

function commandUsage(ctx, command, example) {
  return replyPanel(
    ctx,
    "COMMAND USAGE",
    `Usage: *${ctx.prefix}${command} ${example}*\n\nExample: *${ctx.prefix}${command} ${example}*\n\nType *${ctx.prefix}help* to see all available commands.`,
    "📘",
  );
}

// A small arithmetic parser. It supports +, -, *, /, %, parentheses and decimals.
// It intentionally does not use eval() or execute arbitrary JavaScript.
function calculate(expression) {
  const source = String(expression || "").replace(/\s+/g, "");
  if (!source || source.length > 100) throw new Error("Enter a short math expression.");
  if (!/^[0-9+\-*/%.()]+$/.test(source)) throw new Error("Only numbers and + - * / % ( ) are allowed.");

  const tokens = source.match(/(?:\d+\.?\d*|\.\d+|[()+\-*/%])/g) || [];
  if (tokens.join("") !== source) throw new Error("Invalid math expression.");
  let index = 0;

  function primary() {
    const token = tokens[index++];
    if (token === "(") {
      const value = addSub();
      if (tokens[index++] !== ")") throw new Error("Missing closing parenthesis.");
      return value;
    }
    if (token === "+") return primary();
    if (token === "-") return -primary();
    const value = Number(token);
    if (!Number.isFinite(value)) throw new Error("Invalid number.");
    return value;
  }

  function mulDiv() {
    let value = primary();
    while (["*", "/", "%"].includes(tokens[index])) {
      const operator = tokens[index++];
      const right = primary();
      if ((operator === "/" || operator === "%") && right === 0) {
        throw new Error("Division by zero is not allowed.");
      }
      if (operator === "*") value *= right;
      if (operator === "/") value /= right;
      if (operator === "%") value %= right;
    }
    return value;
  }

  function addSub() {
    let value = mulDiv();
    while (["+", "-"].includes(tokens[index])) {
      const operator = tokens[index++];
      const right = mulDiv();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }

  const result = addSub();
  if (index !== tokens.length || !Number.isFinite(result)) throw new Error("Invalid or incomplete expression.");
  return result;
}

function searchUrl(engine, query) {
  const q = encodeURIComponent(query.trim());
  const urls = {
    duckduckgo: `https://duckduckgo.com/?q=${q}`,
    google: `https://www.google.com/search?q=${q}`,
    youtube: `https://www.youtube.com/results?search_query=${q}`,
    images: `https://www.google.com/search?tbm=isch&q=${q}`,
    news: `https://news.google.com/search?q=${q}`,
    wiki: `https://en.wikipedia.org/w/index.php?search=${q}`,
    github: `https://github.com/search?q=${q}&type=repositories`,
    npm: `https://www.npmjs.com/search?q=${q}`,
    tiktok: `https://www.tiktok.com/search?q=${q}`,
  };
  return urls[engine];
}

function registerSearchCommand(pattern, engine, label, icon = "🔎") {
  register({
    pattern,
    category: "search",
    desc: `Search ${label} for a query`,
    run: (ctx) => {
      const query = getArgs(ctx);
      if (!query) return commandUsage(ctx, pattern, "your search words");
      const url = searchUrl(engine, query);
      return replyPanel(
        ctx,
        `${label.toUpperCase()} SEARCH`,
        `🔍 Query: *${query.slice(0, 300)}*\n\nOpen search results:\n${url}\n\n_This opens the live ${label} results page._`,
        icon,
      );
    },
  });
}

// =====================================================
// ORIGINAL COMMANDS — IMPROVED, NOT REMOVED
// =====================================================

register({
  pattern: "ping",
  category: "general",
  desc: "Show message-send latency and process status",
  run: async (ctx) => {
    const started = process.hrtime.bigint();
    const sent = await ctx.reply("🏓 *Measuring connection...*\n\nPlease wait.");
    const latency = Number(process.hrtime.bigint() - started) / 1e6;
    const memory = process.memoryUsage();
    const result = panel(
      "PONG / CONNECTION STATUS",
      [
        "╭──────────────────────────",
        `│ 🏓 Response: *PONG!*`,
        `│ ⚡ Send latency: *${latency.toFixed(2)} ms*`,
        `│ 🟢 Process: *ACTIVE*`,
        `│ 🔋 Heap: *${mb(memory.heapUsed)}*`,
        `│ 💾 RSS: *${mb(memory.rss)}*`,
        `│ ⏱️ Uptime: *${uptimeText()}*`,
        `│ 🧩 Session: *${ctx.entry?.name || "default"}*`,
        "╰──────────────────────────",
        "_Latency measures the bot's message-send operation; it is not a full internet speed test._",
      ].join("\n"),
      "🏓",
    );

    if (sent?.key && ctx?.sock?.sendMessage) {
      try {
        await ctx.sock.sendMessage(ctx.from, { text: result, edit: sent.key });
        return null;
      } catch {
        // If edit is unsupported, send the completed result as a new message.
      }
    }
    return ctx.reply(result);
  },
});

register({
  pattern: "alive",
  category: "general",
  desc: "Show whether the bot process is online",
  run: (ctx) => replyPanel(
    ctx,
    "BOT IS ONLINE",
    `✅ Status: *RUNNING*\n\n⏱️ Uptime: *${uptimeText()}*\n🔰 Prefix: *${ctx.prefix}*\n🧩 Session: *${ctx.entry?.name || "default"}*\n🖥️ Runtime: *${process.version}*\n\n_The command handler is responding successfully._`,
    "🟢",
  ),
});

register({
  pattern: "uptime",
  category: "general",
  desc: "Display process uptime and memory usage",
  run: (ctx) => {
    const memory = process.memoryUsage();
    return replyPanel(
      ctx,
      "SYSTEM UPTIME",
      `⏱️ Process uptime: *${uptimeText()}*\n\n🧠 Heap used: *${mb(memory.heapUsed)}*\n📦 Heap total: *${mb(memory.heapTotal)}*\n💾 Resident memory: *${mb(memory.rss)}*\n🔗 External memory: *${mb(memory.external)}*\n🖥️ System uptime: *${uptimeText(os.uptime())}*`,
      "⏱️",
    );
  },
});

register({
  pattern: "time",
  category: "utility",
  desc: "Display the current configured local time",
  run: (ctx) => replyPanel(ctx, "CURRENT TIME", `🕒 *${formatDateTime("time")}*\n\nTimezone: *${getMenu()?.timeZone || "Server local timezone"}*`, "🕒"),
});

register({
  pattern: "date",
  category: "utility",
  desc: "Display the current date",
  run: (ctx) => replyPanel(ctx, "CURRENT DATE", `📅 *${formatDateTime("date")}*\n\n🗓️ Calendar: *Gregorian*`, "📅"),
});

register({ pattern: "quote", category: "general", desc: "Send an inspirational quote", run: (ctx) => replyPanel(ctx, "DAILY QUOTE", `“${pick(QUOTES)}”\n\n— Keep building. Keep moving.`, "💬") });
register({ pattern: "joke", category: "general", desc: "Send an appropriate random joke", run: (ctx) => replyPanel(ctx, "RANDOM JOKE", `😄 ${pick(JOKES)}\n\n_One more reason to keep debugging._`, "😂") });
register({ pattern: "fact", category: "general", desc: "Send an interesting fact", run: (ctx) => replyPanel(ctx, "DID YOU KNOW?", `💡 ${pick(FACTS)}\n\n_Learn something new every day._`, "🧠") });
register({ pattern: "motivate", category: "general", desc: "Send motivational content", run: (ctx) => replyPanel(ctx, "STAY MOTIVATED", `🔥 ${pick(MOTIVATION)}\n\n_One step at a time._`, "🔥") });

register({
  pattern: "owner",
  category: "general",
  desc: "Show configured owner and bot information",
  run: (ctx) => {
    const menu = getMenu();
    return replyPanel(
      ctx,
      "BOT OWNER",
      `👤 Owner: *${menu?.ownerName || "Owner"}*\n🤖 Bot: *${menu?.botName || "JESUS-CRASH-V2"}*\n🔰 Prefix: *${ctx.prefix}*\n🧩 Session: *${ctx.entry?.name || "default"}*`,
      "👑",
    );
  },
});

register({
  pattern: "botinfo",
  category: "general",
  desc: "Display detailed bot information",
  run: (ctx) => {
    const menu = getMenu();
    const commands = getVisibleCommands();
    const categories = new Set(commands.map((command) => command.category || "other"));
    return replyPanel(
      ctx,
      "BOT INFORMATION",
      `🤖 Name: *${menu?.botName || "JESUS-CRASH-V2"}*\n👤 Owner: *${menu?.ownerName || "Owner"}*\n🔰 Prefix: *${ctx.prefix}*\n📚 Available commands: *${commands.length}*\n🗂️ Categories: *${categories.size}*\n⏱️ Uptime: *${uptimeText()}*\n🧩 Session: *${ctx.entry?.name || "default"}*\n🟢 Process: *ACTIVE*\n🖥️ Node.js: *${process.version}*`,
      "🤖",
    );
  },
});

register({
  pattern: "help",
  category: "general",
  desc: "Display categorized command instructions",
  run: (ctx) => {
    const groups = {};
    for (const command of getVisibleCommands()) {
      const category = (command.category || "other").toUpperCase();
      (groups[category] ||= []).push(command);
    }

    const body = Object.entries(groups)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([category, commands]) => {
        const lines = commands
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((command) => `│ ➤ *${ctx.prefix}${command.name}* — ${command.desc || "No description"}`)
          .join("\n");
        return `╭──〔 ${category} 〕\n${lines}\n╰──────────────────`;
      })
      .join("\n\n");

    const message = `╭━━━〔 📚 COMMAND CENTER 〕━━━╮\n🤖 *JESUS-CRASH-V2*\n🔰 Prefix: *${ctx.prefix}*\n📦 Commands available: *${getVisibleCommands().length}*\n\n${body}\n\n╰════════〔 TYPE ${ctx.prefix}MENU 〕════════╝`;
    return ctx.reply(message.length > 14000 ? `${message.slice(0, 13900)}\n\n_Use the menu command to see the full command list._` : message);
  },
});

// =====================================================
// NEW SYSTEM / DIAGNOSTIC COMMANDS
// =====================================================

register({
  pattern: "status",
  category: "system",
  desc: "Show a detailed process and host status report",
  run: (ctx) => {
    const info = systemSnapshot();
    const heapPercent = info.memory.heapTotal
      ? ((info.memory.heapUsed / info.memory.heapTotal) * 100).toFixed(1)
      : "0.0";
    const ramPercent = info.totalMemory
      ? (((info.totalMemory - info.freeMemory) / info.totalMemory) * 100).toFixed(1)
      : "0.0";
    return replyPanel(
      ctx,
      "LIVE SYSTEM STATUS",
      `🟢 Process: *RUNNING*\n⏱️ Bot uptime: *${uptimeText()}*\n🖥️ Host: *${os.hostname()}*\n💻 Platform: *${os.type()} ${os.release()}*\n⚙️ Architecture: *${os.arch()}*\n🧮 CPU threads: *${info.parallelism}*\n🧠 CPU: *${info.cpus[0]?.model || "Not reported"}*\n\n📦 Heap used: *${mb(info.memory.heapUsed)} / ${mb(info.memory.heapTotal)} (${heapPercent}%)*\n💾 Process RSS: *${mb(info.memory.rss)}*\n🗄️ System RAM: *${mb(info.totalMemory - info.freeMemory)} / ${mb(info.totalMemory)} (${ramPercent}% used)*\n🟦 Free system RAM: *${mb(info.freeMemory)}*\n🟩 Node.js: *${process.version}*`,
      "📊",
    );
  },
});

register({
  pattern: "memory",
  category: "system",
  desc: "Show detailed process and system memory",
  run: (ctx) => {
    const info = systemSnapshot();
    const used = info.totalMemory - info.freeMemory;
    return replyPanel(
      ctx,
      "MEMORY MONITOR",
      `🧠 Heap used: *${mb(info.memory.heapUsed)}*\n📦 Heap allocated: *${mb(info.memory.heapTotal)}*\n💾 Resident set (RSS): *${mb(info.memory.rss)}*\n🔗 External: *${mb(info.memory.external)}*\n\n🖥️ System used: *${mb(used)}*\n🟢 System free: *${mb(info.freeMemory)}*\n📊 System total: *${mb(info.totalMemory)}*`,
      "💾",
    );
  },
});

register({
  pattern: "cpu",
  category: "system",
  desc: "Display CPU and load information",
  run: (ctx) => {
    const info = systemSnapshot();
    const load = os.loadavg();
    return replyPanel(
      ctx,
      "CPU INFORMATION",
      `🧠 Processor: *${info.cpus[0]?.model || "Not reported"}*\n⚙️ Available parallelism: *${info.parallelism}*\n🧩 Logical CPU entries: *${info.cpus.length}*\n📈 Load average (1m): *${load[0]?.toFixed(2) ?? "N/A"}*\n📈 Load average (5m): *${load[1]?.toFixed(2) ?? "N/A"}*\n📈 Load average (15m): *${load[2]?.toFixed(2) ?? "N/A"}*\n\n_Note: load averages may be unavailable on Windows._`,
      "⚙️",
    );
  },
});

register({
  pattern: "platform",
  category: "system",
  desc: "Show host operating system and runtime details",
  run: (ctx) => replyPanel(
    ctx,
    "PLATFORM DETAILS",
    `🖥️ OS: *${os.type()}*\n📦 Release: *${os.release()}*\n🏗️ Architecture: *${os.arch()}*\n🧬 Platform: *${os.platform()}*\n🟩 Node.js: *${process.version}*\n📍 Hostname: *${os.hostname()}*\n⏱️ Host uptime: *${uptimeText(os.uptime())}*`,
    "🖥️",
  ),
});

register({
  pattern: "version",
  category: "system",
  desc: "Show Node.js and bot runtime versions",
  run: (ctx) => replyPanel(
    ctx,
    "RUNTIME VERSION",
    `🤖 Bot: *${getMenu()?.botName || "JESUS-CRASH-V2"}*\n🟩 Node.js: *${process.version}*\n🏗️ Architecture: *${process.arch}*\n🖥️ Platform: *${process.platform}*\n🧩 Session: *${ctx.entry?.name || "default"}*`,
    "🧬",
  ),
});

register({
  pattern: "model",
  category: "general",
  desc: "Show the bot model identity and character card",
  run: (ctx) => {
    const menu = getMenu();
    return replyPanel(
      ctx,
      "MODEL / CHARACTER PROFILE",
      `╔════════════════════════════╗\n║       J E S U S - C R A S H        ║\n║             V 2                         ║\n╚════════════════════════════╝\n\n🤖 Bot model: *${menu?.botName || "JESUS-CRASH-V2"}*\n🎭 Character: *Helpful • Fast • Reliable*\n⚙️ Runtime: *${process.version}*\n🔰 Prefix: *${ctx.prefix}*\n🟢 Current state: *Online*\n\n_This is the bot's configured identity, not an external AI model name._`,
      "🎭",
    );
  },
});

register({
  pattern: "character",
  alias: ["char", "botart"],
  category: "fun",
  desc: "Display the JESUS-CRASH-V2 ASCII character",
  run: (ctx) => replyPanel(ctx, "BOT CHARACTER", `\n${CHARACTER_ART.join("\n")}\n\n🎭 *JESUS-CRASH-V2*\n_Your assistant is online and ready._`, "🎨"),
});

// =====================================================
// NEW FUN / RANDOM COMMANDS
// =====================================================

register({
  pattern: "8ball",
  category: "fun",
  desc: "Ask the magic eight ball a question",
  run: (ctx) => {
    const question = getArgs(ctx);
    if (!question) return commandUsage(ctx, "8ball", "will I have a good day?");
    return replyPanel(ctx, "MAGIC 8-BALL", `❔ Question: *${question.slice(0, 500)}*\n\n🎱 Answer: *${pick(EIGHT_BALL)}*`, "🎱");
  },
});

register({
  pattern: "coinflip",
  alias: ["flip", "coin"],
  category: "fun",
  desc: "Flip a virtual coin",
  run: (ctx) => {
    const result = Math.random() < 0.5 ? "HEADS" : "TAILS";
    return replyPanel(ctx, "COIN FLIP", `🪙 The coin landed on...\n\n╔══════════════╗\n║    *${result}*    ║\n╚══════════════╝`, "🪙");
  },
});

register({
  pattern: "roll",
  category: "fun",
  desc: "Roll dice, for example 2d20",
  run: (ctx) => {
    const input = getArgs(ctx).toLowerCase() || "1d6";
    const match = input.match(/^(\d{1,2})?d(\d{1,6})$/);
    if (!match) return commandUsage(ctx, "roll", "2d20");
    const count = Number(match[1] || 1);
    const sides = Number(match[2]);
    if (count < 1 || count > 20 || sides < 2 || sides > 100000) {
      return replyPanel(ctx, "DICE LIMIT", "Use 1–20 dice and 2–100,000 sides per die.", "🎲");
    }
    const rolls = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
    return replyPanel(ctx, "DICE ROLL", `🎲 Dice: *${count}d${sides}*\n📊 Results: *${rolls.join(" + ")}*\n🏆 Total: *${rolls.reduce((sum, value) => sum + value, 0)}*`, "🎲");
  },
});

register({
  pattern: "choose",
  category: "fun",
  desc: "Randomly choose one item from a list",
  run: (ctx) => {
    const input = getArgs(ctx);
    const options = input.split(/\s*,\s*|\s+or\s+/i).map((item) => item.trim()).filter(Boolean);
    if (options.length < 2) return commandUsage(ctx, "choose", "pizza, burger, pasta");
    return replyPanel(ctx, "RANDOM CHOICE", `🗳️ Options: *${options.length}*\n\n🏆 My pick:\n*${pick(options).slice(0, 500)}*`, "🎯");
  },
});

register({
  pattern: "random",
  category: "fun",
  desc: "Generate a random number in a range",
  run: (ctx) => {
    const input = getArgs(ctx);
    const parts = input ? input.split(/[\s,]+/) : ["1", "100"];
    if (parts.length > 2 || parts.some((part) => !/^-?\d+$/.test(part))) {
      return commandUsage(ctx, "random", "1 100");
    }
    let min = Number(parts[0]);
    let max = Number(parts[1] ?? parts[0]);
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || Math.abs(min) > 1e12 || Math.abs(max) > 1e12) {
      return replyPanel(ctx, "INVALID RANGE", "Please use safe whole numbers between -1,000,000,000,000 and 1,000,000,000,000.", "⚠️");
    }
    if (min > max) [min, max] = [max, min];
    return replyPanel(ctx, "RANDOM NUMBER", `🎲 Minimum: *${min}*\n🎲 Maximum: *${max}*\n\n🏆 Result: *${Math.floor(Math.random() * (max - min + 1)) + min}*`, "🎲");
  },
});

register({
  pattern: "rps",
  category: "fun",
  desc: "Play rock, paper, scissors",
  run: (ctx) => {
    const user = getArgs(ctx).toLowerCase();
    if (!RPS.includes(user)) return commandUsage(ctx, "rps", "rock | paper | scissors");
    const bot = pick(RPS);
    const outcome = user === bot ? "IT'S A DRAW" :
      ((user === "rock" && bot === "scissors") || (user === "paper" && bot === "rock") || (user === "scissors" && bot === "paper"))
        ? "YOU WIN!" : "BOT WINS!";
    return replyPanel(ctx, "ROCK • PAPER • SCISSORS", `👤 You: *${user.toUpperCase()}*\n🤖 Bot: *${bot.toUpperCase()}*\n\n🏆 *${outcome}*`, "✊");
  },
});

register({
  pattern: "emoji",
  category: "fun",
  desc: "Send a random emoji",
  run: (ctx) => replyPanel(ctx, "RANDOM EMOJI", `Your emoji today:\n\n# ${pick(EMOJIS)}`, "✨"),
});

// =====================================================
// NEW TEXT / UTILITY COMMANDS
// =====================================================

register({
  pattern: "calc",
  alias: ["calculate", "math"],
  category: "utility",
  desc: "Safely calculate a math expression",
  run: (ctx) => {
    const expression = getArgs(ctx);
    if (!expression) return commandUsage(ctx, "calc", "(25 * 4) + 10 / 2");
    try {
      const answer = calculate(expression);
      return replyPanel(ctx, "CALCULATOR", `🧮 Expression: *${expression}*\n\n✅ Result: *${Number(answer.toPrecision(12))}*`, "🧮");
    } catch (error) {
      return replyPanel(ctx, "CALCULATION ERROR", `⚠️ ${error.message}`, "⚠️");
    }
  },
});

register({
  pattern: "reverse",
  category: "utility",
  desc: "Reverse a text message",
  run: (ctx) => {
    const text = getArgs(ctx);
    if (!text) return commandUsage(ctx, "reverse", "hello world");
    return replyPanel(ctx, "REVERSED TEXT", `📝 Original: *${text.slice(0, 1000)}*\n\n🔁 Reversed:\n${Array.from(text).reverse().join("").slice(0, 3000)}`, "🔁");
  },
});

register({
  pattern: "count",
  category: "utility",
  desc: "Count characters, words and lines in text",
  run: (ctx) => {
    const text = getArgs(ctx);
    if (!text) return commandUsage(ctx, "count", "your text here");
    const words = text.trim().split(/\s+/).filter(Boolean);
    const lines = text.split(/\r?\n/);
    return replyPanel(ctx, "TEXT STATISTICS", `🔤 Characters: *${Array.from(text).length}*\n📝 Words: *${words.length}*\n📄 Lines: *${lines.length}*\n🔠 Letters: *${(text.match(/[a-z]/gi) || []).length}*\n🔢 Digits: *${(text.match(/\d/g) || []).length}*\n↔️ Spaces: *${(text.match(/\s/g) || []).length}*`, "📊");
  },
});

register({
  pattern: "say",
  category: "utility",
  desc: "Make the bot repeat a text message",
  run: (ctx) => {
    const text = getArgs(ctx);
    if (!text) return commandUsage(ctx, "say", "Hello everyone!");
    return ctx.reply(`💬 *${text.slice(0, 3500)}*`);
  },
});

register({
  pattern: "whoami",
  category: "utility",
  desc: "Show your WhatsApp display name and chat identifier",
  run: (ctx) => replyPanel(
    ctx,
    "YOUR CHAT PROFILE",
    `👤 Name: *${ctx.pushname || "WhatsApp user"}*\n🆔 Sender ID: *${ctx.sender || ctx.msg?.key?.participant || "Not available"}*\n💬 Chat ID: *${ctx.from || "Not available"}*\n🧩 Session: *${ctx.entry?.name || "default"}*`,
    "👤",
  ),
});

register({
  pattern: "chatid",
  alias: ["id"],
  category: "utility",
  desc: "Show the current chat identifier",
  run: (ctx) => replyPanel(ctx, "CHAT IDENTIFIER", `🆔 *${ctx.from || "Not available"}*`, "🆔"),
});

// =====================================================
// NEW WEB SEARCH SHORTCUTS
// These open real search pages; they do not pretend to
// scrape or return search results from an undocumented API.
// =====================================================

registerSearchCommand("search", "duckduckgo", "DuckDuckGo", "🔎");
registerSearchCommand("google", "google", "Google", "🌐");
registerSearchCommand("youtube", "youtube", "YouTube", "▶️");
registerSearchCommand("images", "images", "Google Images", "🖼️");
registerSearchCommand("news", "news", "Google News", "📰");
registerSearchCommand("wiki", "wiki", "Wikipedia", "📚");
registerSearchCommand("github", "github", "GitHub", "💻");
registerSearchCommand("npm", "npm", "npm", "📦");
registerSearchCommand("tiktok", "tiktok", "TikTok", "🎵");
