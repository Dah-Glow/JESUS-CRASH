import { createHash, randomInt, randomUUID } from "node:crypto";
import { register } from "./registry.js";
import { getState, patchState } from "../lib/bot-state.js";

const TRUTHS = [
  "What is one thing you have never told your closest friend?",
  "What is the most embarrassing thing in your camera roll?",
  "Who was your first serious crush?",
  "What is one habit you would like to change?",
  "What is the biggest lie you have ever told to avoid trouble?",
  "What is something you pretend not to care about, but actually do?",
  "What is your most random fear?",
  "Who in this chat makes you laugh the most?",
];
const DARES = [
  "Send your next message using only emojis.",
  "Give someone in this chat a genuine compliment.",
  "Change your status to a song lyric for ten minutes.",
  "Let the group choose your profile picture for five minutes.",
  "Describe your day using exactly three emojis.",
  "Send a voice note saying the alphabet backwards.",
  "Tell the chat one thing you are grateful for.",
  "Use a funny nickname for yourself for the next ten minutes.",
];
const COMPLIMENTS = [
  "You bring good energy wherever you go. ✨",
  "Your presence makes a difference. 💛",
  "You have a way of making ordinary moments better. 🌟",
  "Keep being yourself — that is your best quality. 🫶",
  "You deserve the same kindness you give everyone else. 💐",
  "Your effort matters, even when nobody sees it. 🏆",
];
const LIGHT_ROASTS = [
  "Your Wi-Fi has better connection skills than you. 📶😂",
  "You have 47 tabs open in your brain and somehow none are responding. 🧠",
  "Your phone battery lasts longer than your attention span. 🔋",
  "You bring loading-screen energy to every conversation. ⏳",
  "Even autocorrect gave up trying to understand you. 🤣",
  "Your plans have more plot twists than a whole TV series. 🎬",
];
const REACTION_EMOJIS = [
  "😍", "❤️", "🔥", "😂", "💯", "👍", "🙏", "👏", "🥰", "😎",
  "✨", "💜", "💙", "💚", "🖤", "🤍", "😮", "😢", "🤔", "🎉",
  "🚀", "🌹", "💫", "🫶", "🤝", "👌", "👀", "🥳", "😇", "🤣",
  "🙌", "💖", "⚡", "🏆", "💎", "🌟", "🥹", "😴", "🤯", "💐",
];

const textOf = (ctx) => String(ctx.text || ctx.args?.join(" ") || "").trim();
const choose = (items) => items[randomInt(items.length)];
const panel = (title, body, icon = "✨") =>
  "╭━━━〔 " + icon + " " + title + " 〕━━━╮\n" +
  body + "\n╰━━━━━━━━━━━━━━━━━━━━━━╯";
const replyPanel = (ctx, title, body, icon) => ctx.reply(panel(title, body, icon));

function toggleAutomation(ctx, key, label) {
  const action = String(ctx.args[0] || "status").toLowerCase();
  const current = getState(ctx.entry.sessionKey).automations[key];
  if (["status", "check"].includes(action)) {
    return ctx.reply("⚙️ " + label + ": *" + (current ? "ON ✅" : "OFF ⛔") + "*");
  }
  if (!["on", "off", "enable", "disable"].includes(action)) {
    return ctx.reply("Usage: *" + ctx.prefix + key.toLowerCase() + " on | off | status*");
  }
  const enabled = action === "on" || action === "enable";
  patchState(ctx.entry.sessionKey, { automations: { [key]: enabled } });
  return ctx.reply("✅ " + label + " is now *" + (enabled ? "ON" : "OFF") + "*.");
}
function stablePercent(first, second) {
  const seed = [String(first).trim().toLowerCase(), String(second).trim().toLowerCase()].sort().join("|");
  const hex = createHash("sha256").update(seed).digest("hex").slice(0, 8);
  return parseInt(hex, 16) % 101;
}
function safeInput(ctx, usage) {
  const value = textOf(ctx);
  if (!value) {
    ctx.reply("📝 Usage: *" + ctx.prefix + usage + "*");
    return null;
  }
  return value;
}
function formatWords(text) {
  return text.toLowerCase().replace(/\b([a-z])/g, (letter) => letter.toUpperCase());
}
function decodeBinary(input) {
  const compact = input.replace(/\s+/g, "");
  if (!/^[01]+$/.test(compact) || compact.length % 8 !== 0) {
    throw new Error("Use binary in 8-bit groups, e.g. 01001000 01101001.");
  }
  const bytes = compact.match(/.{8}/g).map((chunk) => parseInt(chunk, 2));
  return Buffer.from(bytes).toString("utf8");
}

const EXTRA_COMMANDS = [
  {
    pattern: "autoreact", category: "automation",
    desc: "Toggle automatic emoji reactions for DMs and groups",
    usage: ".autoreact on | off | dm on | group off | status", permission: "staff",
    run: (ctx) => {
      const scope = String(ctx.args[0] || "").toLowerCase();
      if (scope === "status") {
        const state = getState(ctx.entry.sessionKey).automations;
        return ctx.reply("✨ *AUTO REACT STATUS*\n" +
          "All messages: *" + (state.autoReact ? "ON" : "OFF") + "*\n" +
          "DMs: *" + (state.autoReactDms ? "ON" : "OFF") + "*\n" +
          "Groups: *" + (state.autoReactGroups ? "ON" : "OFF") + "*");
      }
      if (scope === "dm" || scope === "group") {
        const action = String(ctx.args[1] || "status").toLowerCase();
        const key = scope === "dm" ? "autoReactDms" : "autoReactGroups";
        const current = getState(ctx.entry.sessionKey).automations[key];
        if (action === "status") return ctx.reply("✨ Auto-react in " + scope + ": *" + (current ? "ON" : "OFF") + "*");
        if (!["on", "off"].includes(action)) return ctx.reply("Usage: *.autoreact dm on/off* or *.autoreact group on/off*");
        patchState(ctx.entry.sessionKey, {
          automations: { [key]: action === "on", ...(action === "on" ? { autoReact: true } : {}) },
        });
        return ctx.reply("✅ Auto-react for " + scope + " is now *" + action.toUpperCase() + "*.");
      }
      const action = String(ctx.args[0] || "status").toLowerCase();
      if (action === "on" || action === "off") {
        const enabled = action === "on";
        patchState(ctx.entry.sessionKey, {
          automations: {
            autoReact: enabled,
            autoReactDms: enabled,
            autoReactGroups: enabled,
          },
        });
        return ctx.reply("✅ Automatic reactions for DMs and groups are now *" + action.toUpperCase() + "*.");
      }
      if (action === "status") {
        const state = getState(ctx.entry.sessionKey).automations;
        return ctx.reply(
          "✨ *AUTO REACT STATUS*\n" +
          "All messages: *" + (state.autoReact ? "ON" : "OFF") + "*\n" +
          "DMs: *" + (state.autoReactDms ? "ON" : "OFF") + "*\n" +
          "Groups: *" + (state.autoReactGroups ? "ON" : "OFF") + "*",
        );
      }
      return ctx.reply("Usage: *.autoreact on | off | status* or *.autoreact dm/group on/off*");
    },
  },
  {
    pattern: "anticall", category: "automation",
    desc: "Automatically reject incoming audio and video calls",
    usage: ".anticall on | off | status", permission: "staff",
    run: (ctx) => toggleAutomation(ctx, "antiCall", "Anti-call"),
  },
  {
    pattern: "react", category: "social",
    desc: "React to a replied-to message or the command message",
    usage: ".react ❤️ (reply to a message first)",
    run: async (ctx) => {
      const emoji = String(ctx.args[0] || "❤️").slice(0, 16);
      const key = ctx.quotedKey || ctx.msg.key;
      try {
        await ctx.sock.sendMessage(ctx.from, { react: { text: emoji, key } });
        return null;
      } catch (error) {
        return ctx.reply("❌ I could not react: " + error.message);
      }
    },
  },
  {
    pattern: "unreact", category: "social",
    desc: "Remove the bot's reaction from a replied-to message",
    usage: ".unreact (reply to a message)",
    run: async (ctx) => {
      const key = ctx.quotedKey;
      if (!key) return ctx.reply("↩️ Reply to a message first, then use *.unreact*.");
      try {
        await ctx.sock.sendMessage(ctx.from, { react: { text: "", key } });
        return ctx.reply("✅ Reaction removed.");
      } catch (error) {
        return ctx.reply("❌ Could not remove the reaction: " + error.message);
      }
    },
  },
  {
    pattern: "reactions", category: "social",
    desc: "Show the emoji pool used by automatic reactions",
    run: (ctx) => ctx.reply("✨ *REACTION COLLECTION*\n\n" + REACTION_EMOJIS.join("  ") + "\n\n🤖 Auto-react works in DMs and groups."),
  },
  { pattern: "truth", category: "games", desc: "Get a truth question", run: (ctx) => replyPanel(ctx, "TRUTH", choose(TRUTHS), "🫣") },
  { pattern: "dare", category: "games", desc: "Get a light dare challenge", run: (ctx) => replyPanel(ctx, "DARE", choose(DARES), "🎯") },
  {
    pattern: "compliment", category: "social", desc: "Send a positive compliment",
    run: (ctx) => {
      const target = textOf(ctx);
      return replyPanel(ctx, "GOOD ENERGY", (target ? target + ", " : "") + choose(COMPLIMENTS), "💐");
    },
  },
  {
    pattern: "roast", category: "fun", desc: "Send a friendly, playful roast",
    run: (ctx) => {
      const target = textOf(ctx);
      return replyPanel(ctx, "FRIENDLY ROAST", (target ? target + ": " : "") + choose(LIGHT_ROASTS), "😂");
    },
  },
  {
    pattern: "ship", category: "games", desc: "Calculate a playful compatibility score for two names",
    usage: ".ship name one | name two",
    run: (ctx) => {
      const parts = textOf(ctx).split(/\s*\|\s*|\s*,\s*/).filter(Boolean);
      if (parts.length < 2) return ctx.reply("💞 Usage: *.ship name one | name two*");
      const score = stablePercent(parts[0], parts[1]);
      return replyPanel(ctx, "SHIP METER", parts[0] + " + " + parts[1] + "\n\n" +
        "💗 Compatibility: *" + score + "%*\n" +
        (score >= 80 ? "💍 Perfect fictional match!" : score >= 50 ? "💕 There could be a spark!" : "😂 The friendship route is still open."), "💘");
    },
  },
  {
    pattern: "love", category: "games", desc: "Calculate a playful compatibility percentage",
    usage: ".love name one | name two",
    run: (ctx) => {
      const parts = textOf(ctx).split(/\s*\|\s*|\s*,\s*/).filter(Boolean);
      if (parts.length < 2) return ctx.reply("💗 Usage: *.love name one | name two*");
      const score = stablePercent(parts[0], parts[1]);
      return replyPanel(ctx, "LOVE CALCULATOR", parts[0] + " ❤️ " + parts[1] +
        "\n\n*" + score + "%* compatibility\n" +
        (score >= 80 ? "Soulmate energy 🥰" : score >= 50 ? "A cute connection 💞" : "Maybe besties instead 😂"), "❤️");
    },
  },
  { pattern: "hug", category: "social", desc: "Send a virtual hug", run: (ctx) => replyPanel(ctx, "VIRTUAL HUG", "🫂 Sending a warm hug" + (textOf(ctx) ? " to " + textOf(ctx) : "") + "!\nYou got this. 💛", "🫂") },
  { pattern: "kiss", category: "social", desc: "Send a friendly virtual kiss", run: (ctx) => replyPanel(ctx, "VIRTUAL KISS", "😘 A little kiss" + (textOf(ctx) ? " for " + textOf(ctx) : "") + "!", "😘") },
  { pattern: "highfive", category: "social", desc: "Send a virtual high five", run: (ctx) => replyPanel(ctx, "HIGH FIVE", "🙌 High five" + (textOf(ctx) ? " to " + textOf(ctx) : "") + "!\nKeep that energy.", "🙌") },
  { pattern: "clap", category: "social", desc: "Celebrate a person or moment", run: (ctx) => replyPanel(ctx, "APPLAUSE", "👏👏👏\n" + (textOf(ctx) || "Big applause for you!") + "\n👏👏👏", "🎉") },
  {
    pattern: "mock", category: "fun", desc: "Convert text into playful alternating caps",
    run: (ctx) => {
      const value = safeInput(ctx, "mock your text");
      if (!value) return null;
      const result = Array.from(value).map((ch, i) => i % 2 ? ch.toUpperCase() : ch.toLowerCase()).join("");
      return ctx.reply("🙃 " + result.slice(0, 3500));
    },
  },
  {
    pattern: "reversewords", category: "text", desc: "Reverse the order of words",
    run: (ctx) => {
      const value = safeInput(ctx, "reversewords hello world");
      if (!value) return null;
      return ctx.reply("🔁 " + value.split(/\s+/).reverse().join(" ").slice(0, 3500));
    },
  },
  {
    pattern: "uppercase", category: "text", desc: "Convert text to uppercase",
    run: (ctx) => {
      const value = safeInput(ctx, "uppercase hello world");
      if (!value) return null;
      return ctx.reply(value.toLocaleUpperCase().slice(0, 3500));
    },
  },
  {
    pattern: "lowercase", category: "text", desc: "Convert text to lowercase",
    run: (ctx) => {
      const value = safeInput(ctx, "lowercase HELLO WORLD");
      if (!value) return null;
      return ctx.reply(value.toLocaleLowerCase().slice(0, 3500));
    },
  },
  {
    pattern: "titlecase", category: "text", desc: "Capitalize the first letter of each word",
    run: (ctx) => {
      const value = safeInput(ctx, "titlecase hello world");
      if (!value) return null;
      return ctx.reply(formatWords(value).slice(0, 3500));
    },
  },
  {
    pattern: "initials", category: "text", desc: "Create initials from a name or phrase",
    run: (ctx) => {
      const value = safeInput(ctx, "initials john doe");
      if (!value) return null;
      const result = value.split(/\s+/).filter(Boolean).map((word) => Array.from(word)[0].toUpperCase()).join("");
      return ctx.reply("🔤 *" + result + "*");
    },
  },
  {
    pattern: "acronym", category: "text", desc: "Create an acronym from a phrase",
    run: (ctx) => {
      const value = safeInput(ctx, "acronym laughing out loud");
      if (!value) return null;
      const result = value.split(/\s+/).filter(Boolean).map((word) => word[0].toUpperCase()).join("");
      return replyPanel(ctx, "ACRONYM", value + "\n\n🔠 *" + result + "*", "🔠");
    },
  },
  {
    pattern: "repeat", category: "text", desc: "Repeat text a limited number of times",
    usage: ".repeat 3 hello",
    run: (ctx) => {
      const count = Number(ctx.args[0]);
      const value = ctx.args.slice(1).join(" ").trim();
      if (!Number.isInteger(count) || count < 1 || count > 10 || !value) return ctx.reply("🔁 Usage: *.repeat 1-10 your text*");
      const result = Array(count).fill(value).join("\n");
      if (result.length > 3000) return ctx.reply("⚠️ That repeated message is too long. Use fewer characters or repetitions.");
      return ctx.reply(result);
    },
  },
  {
    pattern: "vaporwave", category: "text", desc: "Convert ASCII characters to full-width aesthetic text",
    run: (ctx) => {
      const value = safeInput(ctx, "vaporwave your text");
      if (!value) return null;
      const result = Array.from(value).map((ch) => {
        const code = ch.charCodeAt(0);
        return code >= 33 && code <= 126 ? String.fromCharCode(code + 0xFEE0) : ch;
      }).join("");
      return ctx.reply("🌌 " + result.slice(0, 2500));
    },
  },
  {
    pattern: "binary", category: "tools", desc: "Encode text to binary or decode binary text",
    usage: ".binary encode Hello | .binary decode 01001000 01101001",
    run: (ctx) => {
      const action = String(ctx.args[0] || "encode").toLowerCase();
      const value = ["encode", "decode"].includes(action) ? ctx.args.slice(1).join(" ") : textOf(ctx);
      if (!value) return ctx.reply("💻 Usage: *.binary encode Hello* or *.binary decode 01001000*");
      try {
        if (action === "decode") return ctx.reply("📥 " + decodeBinary(value).slice(0, 2500));
        if (action !== "encode") return ctx.reply("Use *.binary encode* or *.binary decode*.");
        if (value.length > 300) return ctx.reply("⚠️ Keep input under 300 characters.");
        const encoded = Array.from(Buffer.from(value, "utf8")).map((byte) => byte.toString(2).padStart(8, "0")).join(" ");
        return ctx.reply("📤 " + encoded);
      } catch (error) {
        return ctx.reply("❌ " + error.message);
      }
    },
  },
  {
    pattern: "base64", category: "tools", desc: "Encode or decode Base64 text",
    usage: ".base64 encode hello | .base64 decode aGVsbG8=",
    run: (ctx) => {
      const action = String(ctx.args[0] || "encode").toLowerCase();
      const value = ["encode", "decode"].includes(action) ? ctx.args.slice(1).join(" ") : textOf(ctx);
      if (!value) return ctx.reply("🔐 Usage: *.base64 encode hello* or *.base64 decode aGVsbG8=*");
      if (value.length > 5000) return ctx.reply("⚠️ Input is too long (max 5,000 characters).");
      try {
        if (action === "decode") {
          if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value.replace(/\s+/g, ""))) throw new Error("Invalid Base64 input.");
          return ctx.reply(Buffer.from(value, "base64").toString("utf8").slice(0, 3000));
        }
        return ctx.reply(Buffer.from(value, "utf8").toString("base64"));
      } catch (error) {
        return ctx.reply("❌ " + error.message);
      }
    },
  },
  {
    pattern: "urlencode", category: "tools", desc: "Encode text for use in a URL",
    run: (ctx) => {
      const value = safeInput(ctx, "urlencode hello world");
      if (!value) return null;
      return ctx.reply(encodeURIComponent(value).slice(0, 3500));
    },
  },
  {
    pattern: "urldecode", category: "tools", desc: "Decode URL-encoded text",
    run: (ctx) => {
      const value = safeInput(ctx, "urldecode hello%20world");
      if (!value) return null;
      try { return ctx.reply(decodeURIComponent(value).slice(0, 3500)); }
      catch { return ctx.reply("❌ That URL-encoded text is invalid."); }
    },
  },
  {
    pattern: "sha256", category: "tools", desc: "Generate a SHA-256 hash from text",
    run: (ctx) => {
      const value = safeInput(ctx, "sha256 text to hash");
      if (!value) return null;
      const digest = createHash("sha256").update(value, "utf8").digest("hex");
      return replyPanel(ctx, "SHA-256", digest, "🔒");
    },
  },
  { pattern: "uuid", category: "tools", desc: "Generate a random UUID", run: (ctx) => ctx.reply("🆔 " + randomUUID()) },
  {
    pattern: "password", category: "tools", desc: "Generate a strong random password in a private chat",
    usage: ".password [12-64]",
    run: (ctx) => {
      if (ctx.isGroup) return ctx.reply("🔐 For privacy, use *.password* in a private chat with the bot.");
      const requested = Number(ctx.args[0] || 20);
      if (!Number.isInteger(requested) || requested < 12 || requested > 64) return ctx.reply("🔐 Choose a password length from 12 to 64 characters.");
      const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*_-+=";
      let value = "";
      for (let i = 0; i < requested; i += 1) value += alphabet[randomInt(alphabet.length)];
      return replyPanel(ctx, "GENERATED PASSWORD", value + "\n\n⚠️ Save it somewhere private and do not share it.", "🔐");
    },
  },
  {
    pattern: "json", category: "tools", desc: "Validate and pretty-print JSON",
    run: (ctx) => {
      const value = safeInput(ctx, 'json {"hello":"world"}');
      if (!value) return null;
      try {
        const formatted = JSON.stringify(JSON.parse(value), null, 2);
        if (formatted.length > 3000) return ctx.reply("⚠️ JSON is valid, but too large to display here.");
        return ctx.reply("✅ Valid JSON:\n" + formatted);
      } catch (error) {
        return ctx.reply("❌ Invalid JSON: " + error.message);
      }
    },
  },
];

for (const command of EXTRA_COMMANDS) register(command);

export { EXTRA_COMMANDS, REACTION_EMOJIS };
