import sharp from "sharp";
import pino from "pino";
import { downloadMediaMessage } from "@whiskeysockets/baileys";
import { base44 } from "./runtime.js";

const logger = pino({ level: "silent" });

function textOf(message) {
  const body = message?.message;
  if (!body) return "";
  return (
    body.conversation ||
    body.extendedTextMessage?.text ||
    body.imageMessage?.caption ||
    body.videoMessage?.caption ||
    ""
  );
}

function quotedOf(message) {
  const context = message?.message?.extendedTextMessage?.contextInfo;
  if (!context?.quotedMessage) return null;
  return {
    key: { remoteJid: message.key.remoteJid, id: context.stanzaId, participant: context.participant },
    message: context.quotedMessage,
  };
}

// The menu is never hardcoded here: it is rendered from the menu the user
// published in the dashboard, fetched from the app for that user.
function renderMenu(menu, settings) {
  const prefix = settings?.prefix || ".";
  if (!menu) {
    return `*${settings?.bot_name || "Jesus Crash V2"}*\n\nNo menu has been published yet. Open the Menu Editor in your dashboard and publish it.`;
  }
  const divider = menu.layout === "boxed" ? "━━━━━━━━━━━━" : menu.layout === "compact" ? "─────────" : "";
  const lines = [`*${menu.title}*`];
  if (divider) lines.push(divider);
  if (menu.welcome_message) lines.push("", menu.welcome_message);
  if (menu.description) lines.push(menu.description);

  for (const category of menu.categories || []) {
    lines.push("", `*${category.emoji || "•"} ${category.name}*`);
    for (const command of category.commands || []) {
      const description = command.description ? ` — ${command.description}` : "";
      lines.push(`${prefix}${command.name}${description}`);
    }
  }

  if (menu.footer) lines.push("", `_${menu.footer}_`);
  return lines.join("\n");
}

function downloadBuffer(sock, message) {
  return downloadMediaMessage(message, "buffer", {}, { logger, reuploadRequest: sock.updateMediaMessage });
}

export function createMessageHandler() {
  return async function handleMessage(session, payload) {
    if (payload.type !== "notify") return;

    for (const message of payload.messages || []) {
      if (!message.message || message.key.fromMe) continue;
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
      const lower = text.toLowerCase();

      const custom = (config.custom_commands || []).find((row) => {
        const trigger = row.name.toLowerCase();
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
        if (disabled.has(name)) {
          await session.sock.sendMessage(
            chatId,
            { text: `The ${prefix}${name} command is disabled for this bot.` },
            { quoted: message }
          );
          await log("success");
          continue;
        }

        switch (name) {
          case "menu": {
            if (settings.auto_reactions !== false) {
              await session.sock
                .sendMessage(chatId, { react: { text: settings.reaction_emoji || "⚡", key: message.key } })
                .catch(() => {});
            }
            const body = renderMenu(config.menu, settings);
            if (config.menu?.image_url) {
              await session.sock.sendMessage(
                chatId,
                { image: { url: config.menu.image_url }, caption: body },
                { quoted: message }
              );
            } else {
              await session.sock.sendMessage(chatId, { text: body }, { quoted: message });
            }
            break;
          }
          case "alive":
          case "ping": {
            await session.sock.sendMessage(
              chatId,
              {
                text: `⚡ *${settings.bot_name || "Jesus Crash V2"} is alive*\nLatency: ${Date.now() - started}ms\nPrefix: ${prefix}`,
              },
              { quoted: message }
            );
            break;
          }
          case "owner":
            await session.sock.sendMessage(
              chatId,
              { text: `👤 Owner: ${settings.owner_name || "the bot owner"}` },
              { quoted: message }
            );
            break;
          case "info":
            await session.sock.sendMessage(
              chatId,
              {
                text: [
                  `*${settings.bot_name || "Jesus Crash V2"}*`,
                  `Prefix: ${prefix}`,
                  `Mode: ${settings.mode || "private"}`,
                  `Language: ${settings.language || "en"}`,
                  `Device: ${session.deviceName || "WhatsApp"}`,
                ].join("\n"),
              },
              { quoted: message }
            );
            break;
          case "time":
            await session.sock.sendMessage(
              chatId,
              { text: `🕒 ${new Date().toLocaleString("en-US", { timeZone: settings.timezone || "UTC" })}` },
              { quoted: message }
            );
            break;
          case "sticker": {
            const target = quotedOf(message);
            if (!target) {
              await session.sock.sendMessage(chatId, { text: "Reply to an image with the sticker command." }, { quoted: message });
              break;
            }
            const buffer = await downloadBuffer(session.sock, target);
            const webp = await sharp(buffer)
              .resize(512, 512, { fit: "inside", withoutEnlargement: true })
              .webp({ quality: 82 })
              .toBuffer();
            await session.sock.sendMessage(chatId, { sticker: webp });
            break;
          }
          case "photo":
          case "toimg": {
            const target = quotedOf(message);
            if (!target) {
              await session.sock.sendMessage(
                chatId,
                { text: "Reply to a sticker with this command to turn it into an image." },
                { quoted: message }
              );
              break;
            }
            const buffer = await downloadBuffer(session.sock, target);
            const png = await sharp(buffer).png().toBuffer();
            await session.sock.sendMessage(chatId, { image: png, caption: "Converted by Jesus Crash V2" }, { quoted: message });
            break;
          }
          case "help":
            await session.sock.sendMessage(
              chatId,
              {
                text: [
                  "*How to use this bot*",
                  `Send ${prefix}menu to see every command.`,
                  `${prefix}sticker — reply to an image`,
                  `${prefix}photo — reply to a sticker`,
                  `${prefix}ping — check the bot is online`,
                ].join("\n"),
              },
              { quoted: message }
            );
            break;
          default:
            await session.sock.sendMessage(chatId, { text: `Unknown command. Send ${prefix}menu.` }, { quoted: message });
        }

        await log("success");
      } catch (error) {
        console.error(`[commands] ${name || "custom"} failed:`, error.message);
        await log("error", error.message);
      }
    }
  };
}