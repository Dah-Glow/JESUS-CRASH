import { downloadContentFromMessage } from "@whiskeysockets/baileys";

// Media helpers for the installed Baileys version (6.7.x).
//
// WhatsApp delivers one-time ("view once") and disappearing media inside a
// wrapper message. We unwrap only to *identify* what it is: the wrapper is
// reported as protected and the bytes are never downloaded or forwarded, so the
// sender's one-time-sharing choice is respected. Normal media is returned as a
// downloadable content object.
const KINDS = {
  imageMessage: "image",
  videoMessage: "video",
  audioMessage: "audio",
  documentMessage: "document",
  stickerMessage: "sticker",
};

function toNumber(value) {
  if (typeof value === "number") return value;
  if (typeof value?.toNumber === "function") return value.toNumber();
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function classifyMedia(message) {
  if (!message || typeof message !== "object") return { found: false, wrapper: "none", protected: false };

  let wrapper = "direct";
  let inner = message;

  if (message.viewOnceMessage?.message) {
    wrapper = "viewOnce";
    inner = message.viewOnceMessage.message;
  } else if (message.viewOnceMessageV2?.message) {
    wrapper = "viewOnce";
    inner = message.viewOnceMessageV2.message;
  } else if (message.viewOnceMessageV2Extension?.message) {
    wrapper = "viewOnce";
    inner = message.viewOnceMessageV2Extension.message;
  } else if (message.ephemeralMessage?.message) {
    wrapper = "ephemeral";
    inner = message.ephemeralMessage.message;
  }

  if (inner.documentWithCaptionMessage?.message) {
    if (wrapper === "direct") wrapper = "documentWithCaption";
    inner = inner.documentWithCaptionMessage.message;
  }

  const key = Object.keys(KINDS).find((candidate) => inner[candidate]);
  if (!key) return { found: false, wrapper, protected: wrapper === "viewOnce" || wrapper === "ephemeral" };

  const content = inner[key];
  return {
    found: true,
    wrapper,
    protected: wrapper === "viewOnce" || wrapper === "ephemeral",
    kind: KINDS[key],
    content,
    mimetype: content.mimetype || "",
    fileLength: toNumber(content.fileLength),
    caption: content.caption || "",
    fileName: content.fileName || "",
    seconds: content.seconds ? toNumber(content.seconds) : null,
    ptt: Boolean(content.ptt),
  };
}

export async function downloadMedia(kind, content) {
  const stream = await downloadContentFromMessage(content, kind);
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

export function formatBytes(bytes) {
  const value = toNumber(bytes);
  if (!value) return "unknown size";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(2)} MB`;
}

export function describeMedia(media) {
  const parts = [`Type: *${media.kind}*`];
  if (media.mimetype) parts.push(`Format: ${media.mimetype}`);
  if (media.fileLength) parts.push(`Size: ${formatBytes(media.fileLength)}`);
  if (media.seconds) parts.push(`Duration: ${media.seconds}s`);
  if (media.fileName) parts.push(`File: ${media.fileName}`);
  if (media.caption) parts.push(`Caption: ${media.caption.slice(0, 120)}`);
  return parts.join("\n");
}