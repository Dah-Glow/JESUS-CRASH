import { register } from "./registry.js";
import { classifyMedia, describeMedia, downloadMedia, formatBytes } from "../lib/media.js";

// Media utility built on the installed Baileys version (6.7.x).
//
// Normal media that the bot legitimately received can be inspected and saved to
// the requester's own private chat. One-time ("view once") and disappearing
// media are detected and refused: forwarding them would defeat the sender's
// privacy choice, so no bytes are ever downloaded from those wrappers.
const MAX_FORWARD_BYTES = 64 * 1024 * 1024;

function protectedReply(media, prefix) {
  const kind = media.wrapper === "viewOnce" ? "view-once" : "disappearing";
  const label = media.kind ? ` (${media.kind})` : "";
  return [
    `🔒 That is a *${kind}* message${label}.`,
    "",
    "WhatsApp marks it as one-time media. I will not download, save or forward it — doing so would defeat the sender's choice to share it once.",
    "",
    `Reply ${prefix}vv2 to a normal photo, video, audio or document instead.`,
  ].join("\n");
}

function payloadFor(media, buffer) {
  switch (media.kind) {
    case "image":
      return { image: buffer, mimetype: media.mimetype || "image/jpeg", ...(media.caption ? { caption: media.caption } : {}) };
    case "video":
      return { video: buffer, mimetype: media.mimetype || "video/mp4", ...(media.caption ? { caption: media.caption } : {}) };
    case "audio":
      return { audio: buffer, mimetype: media.mimetype || "audio/mp4", ptt: media.ptt };
    case "document":
      return {
        document: buffer,
        mimetype: media.mimetype || "application/octet-stream",
        fileName: media.fileName || `file-${Date.now()}`,
        ...(media.caption ? { caption: media.caption } : {}),
      };
    case "sticker":
      return { sticker: buffer };
    default:
      return null;
  }
}

register({
  pattern: "vv",
  alias: ["vv3", "vv3notify"],
  category: "media",
  desc: "Inspect a replied-to media message and show what the bot may access",
  run: async (ctx) => {
    if (!ctx.quoted) {
      return ctx.reply(`❌ Reply to a photo, video, audio, document or sticker with ${ctx.prefix}vv`);
    }
    const media = classifyMedia(ctx.quoted);
    if (!media.found) return ctx.reply("❌ That message does not contain readable media.");
    if (media.protected) return ctx.reply(protectedReply(media, ctx.prefix));

    return ctx.reply(
      [
        "🔎 *Media inspected*",
        describeMedia(media),
        "",
        `Save it to your private chat with ${ctx.prefix}vv2 (reply to the same message).`,
      ].join("\n"),
    );
  },
});

register({
  pattern: "vv2",
  alias: ["vv3full"],
  category: "media",
  desc: "Send a replied-to media message to your own private chat",
  run: async (ctx) => {
    if (!ctx.quoted) {
      return ctx.reply(`❌ Reply to a photo, video, audio, document or sticker with ${ctx.prefix}vv2`);
    }
    const media = classifyMedia(ctx.quoted);
    if (!media.found) return ctx.reply("❌ That message does not contain readable media.");
    if (media.protected) return ctx.reply(protectedReply(media, ctx.prefix));
    if (media.fileLength > MAX_FORWARD_BYTES) {
      return ctx.reply(`❌ That file is ${formatBytes(media.fileLength)} — too large to forward safely.`);
    }
    if (!ctx.sender) return ctx.reply("❌ I could not work out your WhatsApp number.");

    let buffer;
    try {
      buffer = await downloadMedia(media.kind, media.content);
    } catch (error) {
      return ctx.reply(`⚠️ The ${media.kind} could not be downloaded — it may have expired.\n_${error.message}_`);
    }
    if (!buffer?.length) {
      return ctx.reply("⚠️ WhatsApp returned an empty file. The media has probably expired.");
    }

    const payload = payloadFor(media, buffer);
    if (!payload) return ctx.reply(`❌ ${media.kind} cannot be forwarded.`);

    await ctx.sock.sendMessage(ctx.sender, payload);
    if (ctx.from !== ctx.sender) {
      return ctx.reply(`✅ Sent the ${media.kind} (${formatBytes(buffer.length)}) to your private chat.`);
    }
    return null;
  },
});

register({
  pattern: "vvhelp",
  category: "media",
  desc: "Usage for the media utility",
  run: async (ctx) => {
    const p = ctx.prefix;
    return ctx.reply(
      [
        "📼 *Media utility*",
        "",
        `${p}vv — reply to media to inspect its type, size and caption.`,
        `${p}vv2 — reply to media to receive it in your own private chat.`,
        `${p}vvhelp — this message.`,
        "",
        "Supported: images, videos, audio, documents and stickers that the bot received normally.",
        "",
        "Not supported: *view-once* and *disappearing* media. WhatsApp marks those as one-time, and forwarding them would defeat the sender's choice — the bot refuses and says so instead of pretending.",
      ].join("\n"),
    );
  },
});