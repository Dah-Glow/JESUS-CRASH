import os from "node:os";
import { register } from "./registry.js";
import { listCommands } from "./registry.js";
import { getMenuConfig } from "../lib/menu-store.js";

const QUOTES = [
  "Discipline is choosing between what you want now and what you want most.",
  "Small steps every day build the life you keep.",
  "You do not rise to the level of your goals, you fall to the level of your systems.",
  "The work you avoid today becomes the pressure you feel tomorrow.",
  "Consistency beats intensity — every single time.",
];

const JOKES = [
  "Why did the developer go broke? Because they used up all their cache.",
  "I told my computer I needed a break, and it said: no problem, I'll go to sleep.",
  "Why do programmers prefer dark mode? Because light attracts bugs.",
  "A SQL query walks into a bar, approaches two tables and asks: may I join you?",
  "I would tell you a UDP joke, but you might not get it.",
];

const FACTS = [
  "Honey never spoils — edible honey has been found in 3,000-year-old tombs.",
  "A day on Venus is longer than a year on Venus.",
  "Octopuses have three hearts and blue blood.",
  "Bananas are berries, but strawberries are not.",
  "The first computer bug was a literal moth, found in 1947.",
];

const MOTIVATION = [
  "Start where you are. Use what you have. Do what you can — then repeat tomorrow.",
  "Nobody feels ready. The prepared ones simply started earlier.",
  "Your community grows one helpful reply at a time.",
  "Progress is quiet. Keep going even when nobody claps.",
];

const pick = (list) => list[Math.floor(Math.random() * list.length)];

function uptimeText() {
  const total = Math.floor(process.uptime());
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${d ? `${d}d ` : ""}${h}h ${m}m ${s}s`;
}

register({
  pattern: "ping",
  category: "general",
  desc: "Show real latency and backend status",
  run: async (ctx) => {
    const started = Date.now();
    const sent = await ctx.reply("🏓 Pinging…");
    const latency = Date.now() - started;
    await ctx.sock.sendMessage(
      ctx.from,
      { text: `🏓 *Pong!*\n\nLatency: *${latency} ms*\nBackend: *online*\nSession: *${ctx.entry.name}*`, edit: sent.key },
      { quoted: ctx.msg },
    );
  },
});

register({
  pattern: "alive",
  category: "general",
  desc: "Show whether the bot is online",
  run: (ctx) => ctx.reply(`✅ *Bot is online*\n\nUptime: *${uptimeText()}*\nPrefix: *${ctx.prefix}*`),
});

register({
  pattern: "uptime",
  category: "general",
  desc: "Display actual uptime",
  run: (ctx) => ctx.reply(`⏱️ *Uptime:* ${uptimeText()}\n🛠️ RAM: *${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1)} MB / ${(os.totalmem() / 1024 / 1024).toFixed(0)} MB*`),
});

register({
  pattern: "time",
  category: "utility",
  desc: "Display current time",
  run: (ctx) =>
    ctx.reply(`🕒 *Time:* ${new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`),
});

register({
  pattern: "date",
  category: "utility",
  desc: "Display current date",
  run: (ctx) =>
    ctx.reply(`📅 *Date:* ${new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}`),
});

register({ pattern: "quote", category: "general", desc: "Send an inspirational quote", run: (ctx) => ctx.reply(`💬 ${pick(QUOTES)}`) });
register({ pattern: "joke", category: "general", desc: "Send an appropriate random joke", run: (ctx) => ctx.reply(`😄 ${pick(JOKES)}`) });
register({ pattern: "fact", category: "general", desc: "Send an interesting fact", run: (ctx) => ctx.reply(`💡 ${pick(FACTS)}`) });
register({ pattern: "motivate", category: "general", desc: "Send motivational content", run: (ctx) => ctx.reply(`🔥 ${pick(MOTIVATION)}`) });

register({
  pattern: "owner",
  category: "general",
  desc: "Show configured owner information",
  run: (ctx) => ctx.reply(`👤 *Owner:* ${ctx.menu?.ownerName || "Owner"}\n🤖 *Bot:* ${ctx.menu?.botName || "JESUS-CRASH-V2 Bot"}`),
});

register({
  pattern: "botinfo",
  category: "general",
  desc: "Display bot information",
  run: (ctx) => {
    const { menu } = getMenuConfig();
    return ctx.reply(
      `🤖 *${menu?.botName || "JESUS-CRASH-V2 Bot"}*\n\n` +
        `👤 Owner: *${menu?.ownerName || "Owner"}*\n` +
        `🔰 Prefix: *${ctx.prefix}*\n` +
        `📚 Commands: *${listCommands().length}*\n` +
        `⏱️ Uptime: *${uptimeText()}*\n` +
        `🧩 Session: *${ctx.entry.name}*`,
    );
  },
});

register({
  pattern: "help",
  category: "general",
  desc: "Display command instructions",
  run: (ctx) => {
    const groups = {};
    for (const c of listCommands()) (groups[c.category] ||= []).push(c.name);
    const body = Object.entries(groups)
      .map(([category, names]) => `*${category.toUpperCase()}*\n${names.map((n) => `• ${ctx.prefix}${n}`).join("\n")}`)
      .join("\n\n");
    return ctx.reply(`📖 *How to use the bot*\n\n${body}\n\nType *${ctx.prefix}menu* for the full menu.`);
  },
});