import { downloadContentFromMessage } from "@whiskeysockets/baileys";
import sharp from "sharp";
import { register } from "./registry.js";

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.from(Buffer.concat(chunks));
}

async function quotedMedia(ctx) {
  const quoted = ctx.quoted;
  if (!quoted) return null;
  const type = quoted.imageMessage ? "image" : quoted.stickerMessage ? "sticker" : quoted.videoMessage ? "video" : null;
  if (!type) return null;
  const stream = await downloadContentFromMessage(quoted[`${type}Message`], type);
  return { buffer: await streamToBuffer(stream), type };
}

async function makeSticker(ctx) {
  const media = await quotedMedia(ctx);
  if (!media) return ctx.reply("❌ Reply to a photo or sticker with this command.");
  if (media.type === "video") return ctx.reply("❌ Video stickers aren't supported yet — send a photo instead.");

  const webp = await sharp(media.buffer)
    .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 85 })
    .toBuffer();

  await ctx.sock.sendMessage(ctx.from, { sticker: webp }, { quoted: ctx.msg });
  return null;
}

register({
  pattern: "s",
  alias: ["stiker", "stikerin"],
  category: "media",
  desc: "Convert a replied-to photo into a WebP sticker",
  run: makeSticker,
});

register({
  pattern: "sticker",
  category: "media",
  desc: "Create a sticker from an image",
  run: makeSticker,
});

register({
  pattern: "toimg",
  category: "media",
  desc: "Convert a sticker into an image",
  run: async (ctx) => {
    const media = await quotedMedia(ctx);
    if (!media || media.type !== "sticker") return ctx.reply("❌ Reply to a sticker with .toimg");
    const png = await sharp(media.buffer).png().toBuffer();
    await ctx.sock.sendMessage(ctx.from, { image: png, caption: "✅ Converted from sticker" }, { quoted: ctx.msg });
    return null;
  },
});