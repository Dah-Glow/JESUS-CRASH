import sharp from "sharp";
import pino from "pino";
import { downloadMediaMessage } from "baileys";
import { base44 } from "./runtime.js";
import { FACTS, JOKES, MOTIVATION, QUOTES } from "./content.js";
import { safeCalculate } from "./calc.js";

const logger = pino({ level: "silent" });
const VERSION = "2.0.0";
const MAX_MEDIA_BYTES = 12 * 1024 * 1024;

class UserError extends Error {}

function textOf(message) {
  const body = message?.message;
  if (!body) return "";
  return (
    body.conversation ||
    body.extendedTextMessage?.text ||
    body.imageMessage?.caption ||
    body.videoMessage?.caption ||
    body.documentMessage?.caption ||
    ""
  );
}

function quotedOf(message) {
  const context =
    message?.message?.extendedTextMessage?.contextInfo ||
    message?.message?.imageMessage?.contextInfo ||
    message?.message?.videoMessage?.contextInfo;
  if (!context?.quotedMessage) return null;
  return {
    key: { remoteJid: message.key.remoteJid, id: context.stanzaId, participant: context.participant },
    message: context.quotedMessage,
  };
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function humanDuration(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return [days ? `${days}d` : null, hours ? `${hours}h` : null, minutes ? `${minutes}m` : null, `${secs}s`]
    .filter(Boolean)
    .join(" ");
}

function maskNumber(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 5) return "not linked";
  return `${digits.slice(0, 3)}••••${digits.slice(-2)}`;
}

function downloadBuffer(sock, message) {
  return downloadMediaMessage(message, "buffer", {}, { logger, reuploadRequest: sock.updateMediaMessage });
}

function imageTarget(message) {
  if (message?.message?.imageMessage) return message;
  const quoted = quotedOf(message);
  if (quoted?.message?.imageMessage) return quoted;
  return null;
}

function stickerTarget(message) {
  if (message?.message?.stickerMessage) return message;
  const quoted = quotedOf(message);
  if (quoted?.message?.stickerMessage) return quoted;
  return null;
}

function assertSize(target) {
  const size = Number(
    target?.message?.imageMessage?.fileLength ||
      target?.message?.stickerMessage?.fileLength ||
      0
  );
  if (size && size > MAX_MEDIA_BYTES) throw new UserError("That file is too large. Send one under 12 MB.");
}

async function toStickerBuffer(buffer) {
  let quality = 80;
  let output = await sharp(buffer)
    .rotate()
    .resize(512, 512, { fit: "inside", withoutEnlargement: true })
    .webp({ quality })
    .toBuffer();
  while (output.length > 1024 * 1024 && quality > 40) {
    quality -= 15;
    output = await sharp(buffer)
      .rotate()
      .resize(512, 512, { fit: "inside", withoutEnlargement: true })
      .webp({ quality })
      .toBuffer();
  }
  return output;
}

// --- registry ---------------------------------------------------------------

const COMMANDS = {
  menu: {
    category: "general",
    description: "Show the menu you published in the Menu Editor",
    usage: ".menu",
    cooldown: 3,
    async run({ sock, message, chatId, config, settings, prefix }) {
      if (settings.auto_reactions !== false) {
        await sock
          .sendMessage(chatId, { react: { text: settings.reaction_emoji || "⚡", key: message.key } })
          .catch(() => {});
      }
      const body = renderMenu(config, settings, prefix);
      if (config.menu?.image_url) {
        await sock.sendMessage(chatId, { image: { url: config.menu.image_url }, caption: body }, { quoted: message });
      } else {
        await sock.sendMessage(chatId, { text: body }, { quoted: message });
      }
      return null;
    },
  },
  ping: {
    category: "general",
    description: "Measure the real reply speed and show the bot status",
    usage: ".ping",
    cooldown: 3,
    run({ session, settings, prefix, startedAt, config }) {
      const latency = Date.now() - startedAt;
      return [
        "⚡ *PONG!*",
        "━━━━━━━━━━━━━━",
        `🚀 *Latency:* ${latency} ms`,
        `🟢 *WhatsApp:* ${session.status === "connected" ? "connected" : session.status}`,
        `🔗 *Dashboard link:* ${config ? "online" : "offline"}`,
        `⏱️ *Server uptime:* ${humanDuration(process.uptime())}`,
        `🤖 *Bot:* ${settings.bot_name || "Jesus Crash V2"}`,
        `🔤 *Prefix:* ${prefix}`,
        "━━━━━━━━━━━━━━",
        "_Measured from your message to this reply._",
      ].join("\n");
    },
  },
  alive: {
    category: "general",
    description: "Check that the bot is online",
    usage: ".alive",
    cooldown: 3,
    run({ session, settings, prefix }) {
      return [
        `✅ *${settings.bot_name || "Jesus Crash V2"} is alive*`,
        `Status: ${session.status}`,
        `Uptime: ${humanDuration(process.uptime())}`,
        `Prefix: ${prefix}`,
      ].join("\n");
    },
  },
  help: {
    category: "general",
    description: "How to use this bot",
    usage: ".help",
    cooldown: 3,
    run({ prefix, config }) {
      const listed = collectCommands(config);
      return [
        "*How to use this bot*",
        `Every command starts with *${prefix}*.`,
        `Send *${prefix}menu* for the full list.`,
        "",
        `• ${prefix}ping — check speed`,
        `• ${prefix}s — reply to a photo to get a sticker`,
        `• ${prefix}toimg — reply to a sticker to get a photo`,
        "",
        `${listed.length} commands are available.`,
      ].join("\n");
    },
  },
  owner: {
    category: "general",
    description: "Show the bot owner",
    usage: ".owner",
    cooldown: 3,
    run({ settings }) {
      return [`👤 *Owner:* ${settings.owner_name || "the bot owner"}`].join("\n");
    },
  },
  botinfo: {
    category: "general",
    description: "Bot name, version, prefix and device",
    usage: ".botinfo",
    aliases: ["info"],
    cooldown: 3,
    run({ settings, prefix, session }) {
      return [
        `🤖 *${settings.bot_name || "Jesus Crash V2"}*`,
        `Version: ${VERSION}`,
        `Prefix: ${prefix}`,
        `Mode: ${settings.mode || "private"}`,
        `Language: ${settings.language || "en"}`,
        `Timezone: ${settings.timezone || "UTC"}`,
        `Device: ${session.deviceName || "WhatsApp"}`,
        `Number: ${maskNumber(session.phone)}`,
      ].join("\n");
    },
  },
  uptime: {
    category: "general",
    description: "How long the bot has been running",
    usage: ".uptime",
    cooldown: 3,
    run({ session }) {
      const linkedFor = session.lastConnectedAt
        ? humanDuration((Date.now() - new Date(session.lastConnectedAt).getTime()) / 1000)
        : "not connected yet";
      return [`⏱️ *Uptime:* ${humanDuration(process.uptime())}`, `🔗 *Linked for:* ${linkedFor}`].join("\n");
    },
  },
  time: {
    category: "utility",
    description: "Current time",
    usage: ".time",
    cooldown: 2,
    run({ settings }) {
      const zone = settings.timezone || "UTC";
      const now = new Date().toLocaleTimeString("en-US", { timeZone: zone, hour12: false });
      return `🕒 *${now}* (${zone})`;
    },
  },
  date: {
    category: "utility",
    description: "Today's date",
    usage: ".date",
    cooldown: 2,
    run({ settings }) {
      const zone = settings.timezone || "UTC";
      const today = new Date().toLocaleDateString("en-US", {
        timeZone: zone,
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      return `📅 *${today}* (${zone})`;
    },
  },
  quote: {
    category: "fun",
    description: "A random inspirational quote",
    usage: ".quote",
    cooldown: 3,
    run() {
      return `💬 ${pick(QUOTES)}`;
    },
  },
  joke: {
    category: "fun",
    description: "A random clean joke",
    usage: ".joke",
    cooldown: 3,
    run() {
      return `😄 ${pick(JOKES)}`;
    },
  },
  fact: {
    category: "fun",
    description: "A random interesting fact",
    usage: ".fact",
    cooldown: 3,
    run() {
      return `🧠 ${pick(FACTS)}`;
    },
  },
  motivate: {
    category: "fun",
    description: "A motivational message",
    usage: ".motivate",
    cooldown: 3,
    run() {
      return `🔥 ${pick(MOTIVATION)}`;
    },
  },
  groupinfo: {
    category: "utility",
    description: "Group name, description and member count",
    usage: ".groupinfo",
    groupOnly: true,
    cooldown: 5,
    async run({ sock, chatId }) {
      const meta = await sock.groupMetadata(chatId);
      return [
        `👥 *${meta.subject}*`,
        meta.desc ? `\n${meta.desc}` : "",
        "",
        `Members: ${meta.participants?.length || 0}`,
        `Admins: ${(meta.participants || []).filter((p) => p.admin).length}`,
        meta.creation ? `Created: ${new Date(meta.creation * 1000).toLocaleDateString("en-US")}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    },
  },
  admins: {
    category: "utility",
    description: "List this group's administrators",
    usage: ".admins",
    groupOnly: true,
    cooldown: 5,
    async run({ sock, chatId }) {
      const meta = await sock.groupMetadata(chatId);
      const admins = (meta.participants || []).filter((p) => p.admin);
      if (!admins.length) return "This group has no administrators.";
      return [
        "*Group administrators*",
        ...admins.map((row) => `• ${row.id.split("@")[0]}${row.admin === "superadmin" ? " (owner)" : ""}`),
      ].join("\n");
    },
  },
  rules: {
    category: "utility",
    description: "Show this group's rules",
    usage: ".rules",
    cooldown: 5,
    run({ settings, isGroup }) {
      if (!isGroup) throw new UserError("Group rules are only available inside a group.");
      const rules = String(settings.rules || "").trim();
      if (!rules) {
        return "No group rules have been set yet. The owner can add them in Bot Settings in the dashboard.";
      }
      return `📜 *Group rules*\n\n${rules}`;
    },
  },
  sticker: {
    category: "media",
    description: "Turn a photo into a sticker",
    usage: ".s (reply to a photo)",
    aliases: ["s"],
    cooldown: 8,
    async run({ sock, message, chatId }) {
      const target = imageTarget(message);
      if (!target) throw new UserError("Reply to a photo with .s, or send the photo with .s as its caption.");
      assertSize(target);
      let buffer;
      try {
        buffer = await downloadBuffer(sock, target);
      } catch {
        throw new UserError("That image could not be downloaded. Try sending it again.");
      }
      if (!buffer?.length) throw new UserError("That image could not be downloaded. Try sending it again.");
      let webp;
      try {
        webp = await toStickerBuffer(buffer);
      } catch {
        throw new UserError("That file is not an image I can convert into a sticker.");
      }
      await sock.sendMessage(chatId, { sticker: webp }, { quoted: message });
      return null;
    },
  },
  toimg: {
    category: "media",
    description: "Turn a sticker into an image",
    usage: ".toimg (reply to a sticker)",
    aliases: ["photo"],
    cooldown: 8,
    async run({ sock, message, chatId }) {
      const target = stickerTarget(message);
      if (!target) throw new UserError("Reply to a sticker with .toimg to turn it into an image.");
      assertSize(target);
      let buffer;
      try {
        buffer = await downloadBuffer(sock, target);
      } catch {
        throw new UserError("That sticker could not be downloaded. Try again.");
      }
      if (!buffer?.length) throw new UserError("That sticker could not be downloaded. Try again.");
      let png;
      try {
        png = await sharp(buffer).png().toBuffer();
      } catch {
        throw new UserError("That sticker could not be converted.");
      }
      await sock.sendMessage(chatId, { image: png, caption: "Converted by Jesus Crash V2" }, { quoted: message });
      return null;
    },
  },
  weather: {
    category: "utility",
    description: "Current weather for a city",
    usage: ".weather Paris",
    cooldown: 10,
    async run({ args }) {
      const city = args.join(" ").trim();
      if (!city) throw new UserError("Which city? For example .weather Paris");
      const geo = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`
      ).then((r) => r.json());
      const place = geo?.results?.[0];
      if (!place) throw new UserError(`I could not find a place called ${city}.`);
      const forecast = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto`
      ).then((r) => r.json());
      const current = forecast?.current;
      if (!current) throw new UserError("The weather service did not answer. Try again shortly.");
      return [
        `🌍 *${place.name}${place.country ? `, ${place.country}` : ""}*`,
        `${weatherEmoji(current.weather_code)} ${weatherText(current.weather_code)}`,
        `🌡️ ${current.temperature_2m}°C (feels like ${current.apparent_temperature}°C)`,
        `💧 Humidity: ${current.relative_humidity_2m}%`,
        `💨 Wind: ${current.wind_speed_10m} km/h`,
      ].join("\n");
    },
  },
  translate: {
    category: "utility",
    description: "Translate text into another language",
    usage: ".translate fr Hello world",
    cooldown: 6,
    async run({ args }) {
      const [target, ...rest] = args;
      const text = rest.join(" ").trim();
      if (!target || !text) throw new UserError("Use it like this: .translate fr Hello world");
      if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(target)) throw new UserError("Send a language code such as fr, es, pt or de.");
      const response = await fetch(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 400))}&langpair=en|${encodeURIComponent(target)}`
      ).then((r) => r.json());
      const translated = response?.responseData?.translatedText;
      if (!translated || /MYMEMORY WARNING/i.test(translated)) {
        throw new UserError("The translation service is busy right now. Try again in a moment.");
      }
      return [`🌐 *${target}*`, translated].join("\n");
    },
  },
  define: {
    category: "utility",
    description: "Look up the definition of a word",
    usage: ".define serendipity",
    cooldown: 6,
    async run({ args }) {
      const word = args.join(" ").trim();
      if (!word) throw new UserError("Which word? For example .define serendipity");
      const rows = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`).then((r) =>
        r.ok ? r.json() : null
      );
      const entry = Array.isArray(rows) ? rows[0] : null;
      const meaning = entry?.meanings?.[0];
      const definition = meaning?.definitions?.[0]?.definition;
      if (!definition) throw new UserError(`I could not find a definition for ${word}.`);
      return [
        `📖 *${entry.word}*${meaning.partOfSpeech ? ` (${meaning.partOfSpeech})` : ""}`,
        definition,
        meaning.definitions?.[1]?.definition ? `\n_${meaning.definitions[1].definition}_` : "",
      ]
        .filter(Boolean)
        .join("\n");
    },
  },
  calc: {
    category: "utility",
    description: "Calculate a sum safely",
    usage: ".calc 12 * (3 + 4)",
    cooldown: 3,
    run({ args }) {
      const expression = args.join(" ").trim();
      if (!expression) throw new UserError("Send a sum, for example .calc 12 * (3 + 4)");
      let result;
      try {
        result = safeCalculate(expression);
      } catch (error) {
        throw new UserError(error.message);
      }
      return `🧮 *${expression}* = *${result}*`;
    },
  },
  poll: {
    category: "utility",
    description: "Create a WhatsApp poll",
    usage: ".poll Question | option 1 | option 2",
    cooldown: 10,
    async run({ sock, chatId, message, args }) {
      const raw = args.join(" ").trim();
      if (!raw) throw new UserError("Use it like this: .poll Best day? | Monday | Friday");
      const parts = raw
        .split("|")
        .map((part) => part.trim())
        .filter(Boolean);
      if (parts.length < 3) throw new UserError("A poll needs a question and at least two options, separated by |.");
      const [question, ...options] = parts;
      if (options.length > 12) throw new UserError("A poll can have at most 12 options.");
      await sock.sendMessage(chatId, {
        poll: { name: question.slice(0, 200), values: options.map((option) => option.slice(0, 100)), selectableCount: 1 },
      });
      return null;
    },
  },
};

function weatherText(code) {
  const map = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Freezing fog",
    51: "Light drizzle",
    53: "Drizzle",
    55: "Heavy drizzle",
    61: "Light rain",
    63: "Rain",
    65: "Heavy rain",
    71: "Light snow",
    73: "Snow",
    75: "Heavy snow",
    80: "Rain showers",
    81: "Rain showers",
    82: "Violent showers",
    95: "Thunderstorm",
    96: "Thunderstorm with hail",
    99: "Severe thunderstorm",
  };
  return map[code] || "Unsettled weather";
}

function weatherEmoji(code) {
  if (code === 0 || code === 1) return "☀️";
  if (code === 2) return "⛅";
  if (code === 3) return "☁️";
  if (code >= 45 && code <= 48) return "🌫️";
  if (code >= 51 && code <= 65) return "🌧️";
  if (code >= 71 && code <= 77) return "❄️";
  if (code >= 80 && code <= 82) return "🌦️";
  if (code >= 95) return "⛈️";
  return "🌤️";
}

// Every name the backend really answers to, including aliases.
const IMPLEMENTED = new Set(
  Object.entries(COMMANDS).flatMap(([key, command]) => [key, ...(command.aliases || [])])
);

// Descriptions live in the Base44 command catalogue so an admin can rewrite
// what the WhatsApp menu says without touching this service.
function catalogDescription(config, name) {
  const key = String(name || "").toLowerCase();
  const row = (config?.catalog || []).find((entry) => entry.key === key);
  return row?.description || "";
}

function isImplemented(name) {
  return Boolean(name) && IMPLEMENTED.has(String(name).toLowerCase());
}

function collectCommands(config) {
  const listed = new Map();
  for (const category of config?.menu?.categories || []) {
    for (const command of category.commands || []) {
      const name = String(command.name || "").toLowerCase();
      if (isImplemented(name)) listed.set(name, true);
    }
  }
  for (const key of Object.keys(COMMANDS)) listed.set(key, true);
  return [...listed.keys()];
}

// The menu is never hardcoded here: it is rendered from the menu the user
// published in the dashboard, filtered to the commands that really work, and
// topped up with any implemented command their menu has not listed yet.
function renderMenu(config, settings, prefix) {
  const menu = config?.menu;
  const botName = settings?.bot_name || "Jesus Crash V2";
  if (!menu) {
    const lines = [`*${botName}*`, "", "_No menu has been published yet. Open the Menu Editor in your dashboard and publish it._", "", "*Available commands*"];
    for (const [key, command] of Object.entries(COMMANDS)) {
      lines.push(`${prefix}${key} — ${command.description}`);
    }
    return lines.join("\n");
  }

  const divider = menu.layout === "boxed" ? "━━━━━━━━━━━━" : menu.layout === "compact" ? "─────────" : "";
  const lines = [`*${menu.title || botName}*`];
  if (divider) lines.push(divider);
  if (menu.welcome_message) lines.push("", menu.welcome_message);
  if (menu.description) lines.push(menu.description);

  const shown = new Set();
  for (const category of menu.categories || []) {
    const commands = (category.commands || []).filter((command) => {
      const name = String(command.name || "").toLowerCase();
      if (!isImplemented(name) || shown.has(name)) return false;
      shown.add(name);
      return true;
    });
    if (!commands.length) continue;
    lines.push("", `*${category.emoji || "•"} ${category.name}*`);
    for (const command of commands) {
      const description = catalogDescription(config, command.name) || command.description;
      lines.push(`${prefix}${command.name}${description ? ` — ${description}` : ""}`);
    }
  }

  const missing = Object.entries(COMMANDS).filter(([key]) => !shown.has(key));
  if (missing.length) {
    lines.push("", "*Core commands*");
    for (const [key, command] of missing) {
      lines.push(`${prefix}${key} — ${catalogDescription(config, key) || command.description}`);
    }
  }

  if (menu.footer) lines.push("", `_${menu.footer}_`);
  return lines.join("\n");
}

// --- dispatch ---------------------------------------------------------------

const cooldowns = new Map();
const seenMessages = new Map();

function alreadySeen(id) {
  if (!id) return false;
  const now = Date.now();
  for (const [key, at] of seenMessages) {
    if (now - at > 120_000) seenMessages.delete(key);
  }
  if (seenMessages.has(id)) return true;
  seenMessages.set(id, now);
  return false;
}

function onCooldown(userId, command, seconds) {
  const key = `${userId}:${command}`;
  const now = Date.now();
  const until = cooldowns.get(key) || 0;
  if (until > now) return true;
  cooldowns.set(key, now + Math.max(1, seconds) * 1000);
  return false;
}

export function createMessageHandler() {
  return async function handleMessage(session, payload) {
    if (payload.type !== "notify") return;

    for (const message of payload.messages || []) {
      if (!message.message || message.key.fromMe) continue;
      if (alreadySeen(message.key.id)) continue;

      const chatId = message.key.remoteJid;
      const isGroup = Boolean(chatId?.endsWith("@g.us"));
      const started = Date.now();

      let config;
      try {
        config = await base44.config(session.userId);
      } catch (error) {
        console.error("[commands] could not load bot config:", error.message);
        continue;
      }

      const settings = config.settings || {};
      const prefix = settings.prefix || ".";
      const text = textOf(message).trim();
      if (!text) continue;

      const disabled = new Set(settings.disabled_commands || []);
      const builtIn = text.startsWith(prefix);
      const name = builtIn ? text.slice(prefix.length).split(/\s+/)[0].toLowerCase() : null;
      const args = builtIn ? text.slice(prefix.length).split(/\s+/).slice(1) : [];
      const lower = text.toLowerCase();

      const custom = (config.custom_commands || []).find((row) => {
        const trigger = String(row.name || "").toLowerCase();
        const triggerPrefix = row.prefix || prefix;
        if (row.trigger_type === "contains") return lower.includes(trigger);
        if (row.trigger_type === "starts_with") return lower.startsWith(`${triggerPrefix}${trigger}`);
        return lower === `${triggerPrefix}${trigger}`;
      });

      async function log(status, errorMessage) {
        await base44.execution({
          user_id: session.userId,
          session_ref: session.ref,
          command_name: name || custom?.name || "custom",
          status,
          error_message: errorMessage,
          duration_ms: Date.now() - started,
          chat_type: isGroup ? "group" : "private",
        });
      }

      async function reply(body) {
        await session.sock.sendMessage(chatId, { text: body }, { quoted: message });
      }

      try {
        // A user's own command always wins over a built-in of the same name.
        if (custom && (!builtIn || custom.name === name)) {
          if (custom.response_type === "reaction" && custom.reaction_emoji) {
            await session.sock.sendMessage(chatId, { react: { text: custom.reaction_emoji, key: message.key } });
          } else if (custom.response_type === "image" && custom.response_image_url) {
            await session.sock.sendMessage(
              chatId,
              { image: { url: custom.response_image_url }, caption: custom.response_text || "" },
              { quoted: message }
            );
          } else if (custom.response_text) {
            await session.sock.sendMessage(chatId, { text: custom.response_text }, { quoted: message });
          }
          await log("success");
          continue;
        }

        if (!builtIn) continue;

        const command = COMMANDS[name];
        if (!command) {
          await reply(`Unknown command. Send *${prefix}menu* to see what I can do.`);
          await log("success");
          continue;
        }

        if (disabled.has(name)) {
          await reply(`The ${prefix}${name} command is disabled for this bot.`);
          await log("success");
          continue;
        }

        if (command.groupOnly && !isGroup) {
          await reply(`*${prefix}${name}* only works inside a group.`);
          await log("success");
          continue;
        }

        if (onCooldown(session.userId, name, command.cooldown || 3)) {
          await reply(`Slow down a little — *${prefix}${name}* is cooling down.`);
          await log("success");
          continue;
        }

        const output = await command.run({
          sock: session.sock,
          session,
          settings,
          prefix,
          message,
          chatId,
          isGroup,
          args,
          text,
          startedAt: started,
          config,
        });

        if (typeof output === "string" && output.trim()) await reply(output);
        await log("success");
      } catch (error) {
        const friendly = error instanceof UserError ? error.message : "Something went wrong running that command.";
        console.error(`[commands] ${name || "custom"} failed:`, error.message);
        await reply(`⚠️ ${friendly}`).catch(() => {});
        await log("error", error.message);
      }
    }
  };
}