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


function addStickerPackExif(webp, packName, author) {
  if (webp.toString("ascii", 0, 4) !== "RIFF" || webp.toString("ascii", 8, 12) !== "WEBP") {
    throw new Error("Sticker encoder did not return a valid WebP image.");
  }
  const json = Buffer.from(JSON.stringify({
    "sticker-pack-id": "jesus-crash-custom-pack",
    "sticker-pack-name": packName,
    "sticker-pack-publisher": author,
    emojis: ["🎭"],
  }));
  const tiff = Buffer.alloc(26 + json.length);
  tiff.write("II", 0, "ascii");
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8);
  tiff.writeUInt16LE(0x5741, 10);
  tiff.writeUInt16LE(7, 12);
  tiff.writeUInt32LE(json.length, 14);
  tiff.writeUInt32LE(26, 18);
  tiff.writeUInt32LE(0, 22);
  json.copy(tiff, 26);

  const chunkHeader = Buffer.alloc(8);
  chunkHeader.write("EXIF", 0, "ascii");
  chunkHeader.writeUInt32LE(tiff.length, 4);
  const padding = tiff.length % 2 ? Buffer.from([0]) : Buffer.alloc(0);
  const exifChunk = Buffer.concat([chunkHeader, tiff, padding]);
  const result = Buffer.concat([webp, exifChunk]);
  result.writeUInt32LE(result.length - 8, 4);
  return result;
}

async function takeCustomSticker(ctx) {
  const media = await quotedMedia(ctx);
  if (!media || !["image", "sticker"].includes(media.type)) {
    return ctx.reply("❌ Reply to a sticker or an image, then send ✌🏻.");
  }
  if (!media.buffer?.length) return ctx.reply("❌ Failed to download the replied media.");

  const packName = "𓄂⍣⃝𝐆𝚯𝐃𝄟✮͢≛𝐃𝐀𝐖𝐄𝐍𝐒𝄟✮⃝🧭𓄂";
  const author = "☠️";
  const webp = await sharp(media.buffer, { animated: false })
    .rotate()
    .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 100, effort: 5 })
    .toBuffer();
  const sticker = addStickerPackExif(webp, packName, author);
  await ctx.sock.sendMessage(ctx.from, { sticker }, { quoted: ctx.msg });
}

register({
  pattern: "✌🏻",
  category: "media",
  desc: "Convert a replied image or sticker using the custom sticker pack",
  run: takeCustomSticker,
});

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