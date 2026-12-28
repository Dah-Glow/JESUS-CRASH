import { downloadContentFromMessage } from "@whiskeysockets/baileys";
import sharp from "sharp";
import ffmpeg from "fluent-ffmpeg";
import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";
import TGS from "@boobablopars/tgs-to";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { register } from "./registry.js";

ffmpeg.setFfmpegPath(ffmpegInstaller.path);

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

async function convertVideoToSticker(inputPath, outputPath, { duration, fps, size, quality }) {
  await new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .outputOptions([
        "-t", String(duration),
        "-an",
        "-vf", `fps=${fps},scale=${size}:${size}:force_original_aspect_ratio=decrease,pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`,
        "-c:v", "libwebp",
        "-lossless", "0",
        "-q:v", String(quality),
        "-compression_level", "6",
        "-loop", "0",
        "-preset", "picture",
        "-vsync", "0",
      ])
      .format("webp")
      .on("end", resolve)
      .on("error", reject)
      .save(outputPath);
  });
}

async function createWhatsAppSizedVideoSticker(inputPath, outputPath) {
  // Try to preserve a useful opening segment first. If it is still too large,
  // progressively shorten the segment and reduce frame rate, dimensions and quality.
  const attempts = [
    { duration: 5, fps: 12, size: 512, quality: 50 },
    { duration: 5, fps: 10, size: 512, quality: 40 },
    { duration: 5, fps: 8, size: 384, quality: 35 },
    { duration: 4, fps: 8, size: 384, quality: 30 },
    { duration: 3, fps: 7, size: 320, quality: 30 },
    { duration: 2, fps: 6, size: 320, quality: 25 },
    { duration: 1, fps: 5, size: 256, quality: 20 },
  ];
  const maxBytes = 490 * 1024; // leave headroom below WhatsApp's 500 KB cap
  let lastError;

  for (const settings of attempts) {
    await rm(outputPath, { force: true }).catch(() => {});
    try {
      await convertVideoToSticker(inputPath, outputPath, settings);
      const sticker = await readFile(outputPath);
      if (sticker.length > 0 && sticker.length <= maxBytes) return sticker;
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError) throw lastError;
  throw new Error("This video could not be compressed below WhatsApp's 500 KB sticker limit, even after shortening the clip.");
}

async function createHighQualityPhotoSticker(inputBuffer) {
  // WhatsApp stickers are rendered on a 512 x 512 canvas. Keep the subject
  // as large as possible without cropping it, and downsample high-resolution
  // originals with Lanczos for clean edges and detail.
  const maxBytes = 490 * 1024; // leave headroom under WhatsApp's 500 KB ceiling
  const qualityProfiles = [
    { size: 512, quality: 100 },
    { size: 512, quality: 96 },
    { size: 512, quality: 92 },
    { size: 512, quality: 88 },
    { size: 512, quality: 84 },
    { size: 480, quality: 82 },
    { size: 448, quality: 80 },
    { size: 384, quality: 76 },
    { size: 320, quality: 72 },
  ];

  let best = null;
  for (const profile of qualityProfiles) {
    const output = await sharp(inputBuffer, { limitInputPixels: 100_000_000 })
      .rotate()
      .resize(profile.size, profile.size, {
        fit: "contain",
        position: "centre",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
        kernel: sharp.kernel.lanczos3,
      })
      .sharpen({ sigma: 0.7, m1: 0.4, m2: 1.2 })
      .webp({ quality: profile.quality, effort: 6, smartSubsample: true })
      .toBuffer();

    if (!best || output.length < best.length) best = output;
    if (output.length <= maxBytes) return output;
  }

  if (best?.length) {
    throw new Error("This photo could not be encoded below WhatsApp's 500 KB sticker limit.");
  }
  throw new Error("Could not create a WebP sticker from this photo.");
}

async function makeSticker(ctx) {
  const quoted = await quotedMedia(ctx);
  const ownMessage = ctx.msg?.message || {};
  const directType = ownMessage.imageMessage ? "image" : ownMessage.videoMessage ? "video" : null;
  const media = quoted || (directType
    ? {
        type: directType,
        buffer: await streamToBuffer(await downloadContentFromMessage(ownMessage[directType + "Message"], directType)),
      }
    : null);

  if (!media) return ctx.reply("📸🎥 Send a photo/video with .s as the caption, or reply to a photo/video with .s.");

  if (media.type === "video") {
    const workDir = await mkdtemp(path.join(tmpdir(), "jesus-crash-video-sticker-"));
    try {
      if (!media.buffer?.length) return ctx.reply("❌ Failed to download the video.");
      const inputPath = path.join(workDir, "input-video.mp4");
      const outputPath = path.join(workDir, "animated-sticker.webp");
      await writeFile(inputPath, media.buffer);
      const sticker = await createWhatsAppSizedVideoSticker(inputPath, outputPath);
      if (!sticker.length) throw new Error("FFmpeg produced an empty sticker.");
      await ctx.sock.sendMessage(ctx.from, { sticker }, { quoted: ctx.msg });
      return null;
    } finally {
      await rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  if (!media.buffer?.length) return ctx.reply("❌ Failed to download the photo.");

  try {
    const webp = await createHighQualityPhotoSticker(media.buffer);
    await ctx.sock.sendMessage(ctx.from, { sticker: webp }, { quoted: ctx.msg });
  } catch (error) {
    return ctx.reply(`❌ Photo sticker conversion failed: ${error.message}`);
  }
  return null;
}


function addStickerPackExif(webp, packName, author = "") {
  if (webp.toString("ascii", 0, 4) !== "RIFF" || webp.toString("ascii", 8, 12) !== "WEBP") {
    throw new Error("Sticker encoder did not return a valid WebP image.");
  }
  const json = Buffer.from(JSON.stringify({
    "sticker-pack-id": "jesus-crash-custom-pack",
    "sticker-pack-name": packName,
    ...(author ? { "sticker-pack-publisher": author } : {}),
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

  const packName = "~Tʀᴜᴇ ʟ. ᴅᴀᴡᴇɴs.ᴅ¿";
  const webp = await sharp(media.buffer, { animated: false })
    .rotate()
    .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 100, effort: 5 })
    .toBuffer();
  const sticker = addStickerPackExif(webp, packName);
  await ctx.sock.sendMessage(ctx.from, { sticker }, { quoted: ctx.msg });
}


const TELEGRAM_PACK_NAME = "~Tʀᴜᴇ ʟ. ᴅᴀᴡᴇɴs.ᴅ¿";

function telegramStickerSetName(input) {
  const value = String(input || "").trim();
  if (/^[A-Za-z0-9_]{5,64}$/.test(value)) return value;
  try {
    const url = new URL(value.startsWith("http") ? value : `https://${value}`);
    if (!["t.me", "www.t.me", "telegram.me", "www.telegram.me"].includes(url.hostname.toLowerCase())) return null;
    const match = url.pathname.match(/^\/(?:addstickers|addemoji)\/([A-Za-z0-9_]+)\/?$/i);
    return match?.[1] || null;
  } catch {
    return null;
  }
}

async function telegramApi(method, token, params = {}) {
  const url = new URL(`https://api.telegram.org/bot${token}/${method}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  const response = await fetch(url, { signal: AbortSignal.timeout(25_000) });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.ok) {
    throw new Error(body?.description || `Telegram API request failed (${response.status}).`);
  }
  return body.result;
}

async function downloadTelegramFile(token, fileId) {
  const file = await telegramApi("getFile", token, { file_id: fileId });
  if (!file?.file_path || (file.file_size && file.file_size > 20 * 1024 * 1024)) {
    throw new Error("Telegram sticker file is missing or exceeds the 20 MB safety limit.");
  }
  const url = `https://api.telegram.org/file/bot${token}/${file.file_path}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Could not download Telegram sticker (${response.status}).`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 20 * 1024 * 1024) throw new Error("Telegram sticker download is empty or too large.");
  return bytes;
}

async function importTelegramStickerPack(ctx) {
  const packName = telegramStickerSetName(ctx.args[0]);
  if (!packName) {
    return ctx.reply("❌ Send a Telegram sticker-pack link. Example: .tgpack https://t.me/addstickers/PackName");
  }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return ctx.reply("❌ Telegram import is not configured. Add TELEGRAM_BOT_TOKEN to the WhatsApp backend environment, then redeploy.");

  const workDir = await mkdtemp(path.join(tmpdir(), "jesus-crash-tgpack-"));
  let sent = 0;
  let skipped = 0;
  try {
    const set = await telegramApi("getStickerSet", token, { name: packName });
    const stickers = Array.isArray(set?.stickers) ? set.stickers : [];
    if (!stickers.length) return ctx.reply("❌ Telegram returned an empty sticker pack.");
    if (stickers.length > 120) return ctx.reply("❌ This pack has more than 120 stickers. Split it into smaller packs before importing.");

    await ctx.reply(`⏳ Importing *${set.title || packName}* — ${stickers.length} stickers. I'll send them one by one.`);
    for (let index = 0; index < stickers.length; index += 1) {
      const item = stickers[index];
      try {
        if (item.is_video) { skipped += 1; continue; }
        const input = await downloadTelegramFile(token, item.file_id);
        let webp;
        if (item.is_animated) {
          const inputPath = path.join(workDir, `sticker-${index}.tgs`);
          const outputPath = path.join(workDir, `sticker-${index}.webp`);
          await writeFile(inputPath, input);
          const converter = new TGS(inputPath);
          await converter.convertToWebp(outputPath);
          webp = await readFile(outputPath);
        } else {
          webp = await sharp(input)
            .rotate()
            .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
            .webp({ quality: 95, effort: 5 })
            .toBuffer();
        }
        if (webp.length > 500 * 1024) { skipped += 1; continue; }
        const sticker = addStickerPackExif(webp, TELEGRAM_PACK_NAME);
        await ctx.sock.sendMessage(ctx.from, { sticker }, { quoted: ctx.msg });
        sent += 1;
        await new Promise((resolve) => setTimeout(resolve, 350));
      } catch (error) {
        skipped += 1;
        ctx.sock.logger?.warn?.({ error: error.message }, "Telegram sticker import item skipped");
      }
    }
    await ctx.reply(`✅ Import finished. Sent: ${sent}. Skipped: ${skipped}. Pack metadata: *${TELEGRAM_PACK_NAME}*. Video stickers and files that exceed WhatsApp's 500 KB sticker limit are skipped.`);
  } catch (error) {
    await ctx.reply(`❌ Telegram sticker import failed: ${error.message}`);
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

register({
  pattern: "tgpack",
  alias: ["tgstickers", "telegramstickers"],
  category: "media",
  desc: "Import a Telegram sticker pack link and send compatible stickers with the custom pack name",
  run: importTelegramStickerPack,
});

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
  desc: "Create a high-quality, full-size WhatsApp sticker from a photo",
  run: makeSticker,
});

register({
  pattern: "sticker",
  category: "media",
  desc: "Create a high-quality, full-size WhatsApp sticker from an image",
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