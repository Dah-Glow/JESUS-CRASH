import fs from "node:fs";
import pino from "pino";
import QRCode from "qrcode";
import {
  Browsers,
  DisconnectReason,
  delay,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  makeWASocket,
  useMultiFileAuthState,
} from "@whiskeysockets/baileys";
import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { deliverConnectedMessage } from "./lib/connected-message.js";
import { shouldProcessMessage } from "./lib/message-routing.js";
import { reportConnection } from "./lib/report.js";
import { isTracked, trackSent } from "./lib/bot-state.js";
import { handleStatus } from "./lib/autostatus.js";
import { ensureDir, maskPhone, sessionDir, setStatus, stats } from "./store.js";
import { handleMessage } from "./commands/index.js";
import { createMessageCache } from "./lib/message-cache.js";
import { getState } from "./lib/bot-state.js";

const silent = pino({ level: "fatal" }).child({ level: "fatal" });

// Sessions whose confirmation is being delivered right now.
const greeting = new Set();

// Every status transition goes through here: memory + disk + the dashboard
// record, so the database reflects the real socket even when no browser is open.
function syncStatus(entry, status, extra = {}, message = "") {
  setStatus(entry, status, extra);
  logger.info("session status updated", { sessionKey: entry.sessionKey, status });
  reportConnection({
    entry,
    status,
    message: message || `Session ${status}.`,
    lastError: extra.lastError || null,
    phoneMasked: maskPhone(entry.phone),
  });
}

// One confirmation per newly linked session. WhatsApp rejects a send that lands
// before the post-pairing app-state sync finishes (`bad-request`), so attempts
// are spaced out; only a resolved sendMessage marks the session as greeted.
const GREET_ATTEMPTS_MS = [5_000, 10_000, 20_000, 40_000];

async function greetConnectedAccount(sock, entry) {
  if (entry.greetedAt) return;
  if (greeting.has(entry.sessionKey)) return;
  greeting.add(entry.sessionKey);

  try {
    for (let attempt = 0; attempt < GREET_ATTEMPTS_MS.length; attempt += 1) {
      await delay(GREET_ATTEMPTS_MS[attempt]);
      if (entry.sock !== sock) {
        logger.warn("connection confirmation aborted: socket was replaced", { sessionKey: entry.sessionKey });
        return;
      }
      try {
        const sent = await deliverConnectedMessage(sock, entry, attempt + 1);
        if (!sent) return;
        entry.greetedAt = new Date().toISOString();
        setStatus(entry, "connected");
        logger.info("connection confirmation delivered", { sessionKey: entry.sessionKey, attempt: attempt + 1 });
        return;
      } catch (error) {
        stats.errors += 1;
        logger.error("connection confirmation attempt failed", {
          sessionKey: entry.sessionKey,
          attempt: attempt + 1,
          error: error.message,
          detail: String(error?.output?.payload?.message || error?.stack || "").slice(0, 300),
        });
        if (attempt === GREET_ATTEMPTS_MS.length - 1) {
          logger.error("connection confirmation gave up — retried on the next connection", {
            sessionKey: entry.sessionKey,
          });
        }
      }
    }
  } finally {
    greeting.delete(entry.sessionKey);
  }
}

async function renderQr(entry, qr) {
  try {
    entry.qr = await QRCode.toDataURL(qr, {
      margin: 1,
      width: 340,
      color: { dark: "#0a0714", light: "#ffffff" },
    });
    entry.qrExpiresAt = new Date(Date.now() + config.limits.qrTtlMs).toISOString();
    stats.qrCodes += 1;
    setStatus(entry, "waiting_qr");
  } catch (error) {
    stats.errors += 1;
    logger.error("qr render failed", { error: error.message });
  }
}

// Opens (or reopens) the Baileys socket for an entry. Credentials are reused —
// the session directory is never wiped here.
export async function openSocket(entry) {
  // One socket per session: a second one would take the account over and fight
  // the first for the same credentials.
  if (entry.sock) return entry.sock;

  const dir = ensureDir(sessionDir(entry.sessionKey));
  const { state, saveCreds } = await useMultiFileAuthState(dir);
  // Keep the retry cache on the session entry so it survives socket reconnects.
  const messageCache = entry.messageCache || createMessageCache();
  entry.messageCache = messageCache;

  let version;
  try {
    ({ version } = await fetchLatestBaileysVersion());
  } catch {
    version = undefined;
  }

  const sock = makeWASocket({
    version,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, silent),
    },
    printQRInTerminal: false,
    logger: silent,
    browser: Browsers.windows("Chrome"),
    markOnlineOnConnect: false,
    generateHighQualityLinkPreview: false,
    defaultQueryTimeoutMs: 60_000,
    connectTimeoutMs: 60_000,
    keepAliveIntervalMs: 30_000,
    retryRequestDelayMs: 250,
    maxRetries: 5,
    syncFullHistory: false,
    // Keep Baileys' own retry cache enabled and bounded. v7.2+ also stores
    // message secrets in the auth key store, improving encrypted retry delivery.
    recentMessageCache: { maxMessages: 512, ttlMs: 12 * 60 * 60 * 1000 },
    // Retry receipts must only be answered with messages this device sent.
    // Returning a received message here can cause incorrect/unsafe resend behavior.
    getMessage: async (key) => {
      if (!key?.fromMe) return undefined;
      return messageCache.get(key);
    },
  });

  entry.sock = sock;
  entry.registered = Boolean(state.creds?.registered);
  entry.closedByUser = false;

  // Remember every message the bot sends, so `.clearall` can revoke its own
  // output later instead of guessing at message ids.
  const rawSendMessage = sock.sendMessage.bind(sock);
  sock.sendMessage = async (jid, content, options) => {
    const result = await rawSendMessage(jid, content, options);
    try {
      messageCache.remember(result);
    } catch {
      /* retry-cache writes must never break a successful send */
    }
    try {
      if (result?.key?.id) trackSent(entry.sessionKey, result.key.remoteJid || jid, result.key);
    } catch {
      /* tracking must never break a send */
    }
    return result;
  };

  // Reject incoming WhatsApp calls automatically when anti-call is enabled.
  // Baileys emits call updates; only an incoming offer should be rejected.
  entry.rejectedCalls ||= new Set();
  sock.ev.on("call", async (updates) => {
    if (entry.sock !== sock) return;
    for (const call of Array.isArray(updates) ? updates : []) {
      if (call?.status !== "offer" || !call.id || !call.from) continue;
      if (!getState(entry.sessionKey).automations.antiCall) continue;
      const callerDigits = String(call.from).split("@")[0].split(":")[0].replace(/\D/g, "");
      const ownDigits = String(sock.user?.id || "").split("@")[0].split(":")[0].replace(/\D/g, "");
      if (callerDigits && ownDigits && callerDigits === ownDigits) continue;
      if (entry.rejectedCalls.has(call.id)) continue;
      entry.rejectedCalls.add(call.id);
      while (entry.rejectedCalls.size > 200) {
        entry.rejectedCalls.delete(entry.rejectedCalls.values().next().value);
      }
      try {
        await sock.rejectCall(call.id, call.from);
        logger.info("incoming WhatsApp call rejected automatically", {
          sessionKey: entry.sessionKey,
          callType: call.isVideo ? "video" : "audio",
        });
      } catch (error) {
        // Allow a later retry if WhatsApp rejects this attempt temporarily.
        entry.rejectedCalls.delete(call.id);
        logger.warn("automatic call rejection failed", {
          sessionKey: entry.sessionKey,
          error: error.message,
        });
      }
    }
  });

  sock.ev.on("creds.update", saveCreds);

  // Record real-time delivery receipts for the owner's outgoing messages.
  // This logs identifiers/status only; never message text or encryption material.
  sock.ev.on("messages.update", (updates) => {
    if (entry.sock !== sock || !Array.isArray(updates)) return;
    for (const item of updates) {
      const key = item?.key;
      const status = item?.update?.status;
      if (!key?.fromMe || !key.id || status === undefined) continue;
      logger.info("outgoing WhatsApp delivery status", {
        sessionKey: entry.sessionKey,
        messageId: key.id,
        status,
      });
    }
  });

  sock.ev.on("connection.update", async (update) => {
    // A newer socket replaced this one — its events must not drive the session.
    if (entry.sock !== sock) {
      if (update.connection) {
        logger.info("ignoring connection update from a replaced socket", {
          sessionKey: entry.sessionKey,
          connection: update.connection,
        });
      }
      return;
    }

    const { connection, lastDisconnect, qr, isNewLogin } = update;

    if (qr) await renderQr(entry, qr);

    if (isNewLogin) {
      logger.info("new login registered", { sessionKey: entry.sessionKey });
    }

    if (connection === "open") {
      entry.registered = true;
      entry.conflicts = 0;
      // The socket is authoritative for the linked number: a QR session has no
      // phone on the record until this point.
      const linkedPhone = String(sock.user?.id || "").split(":")[0].split("@")[0].replace(/\D/g, "");
      if (linkedPhone) entry.phone = linkedPhone;
      syncStatus(entry, "connected", {}, "WhatsApp connection opened.");
      logger.info("whatsapp connection opened", {
        sessionKey: entry.sessionKey,
        hasLinkedUser: Boolean(sock.user?.id),
        greetedAt: entry.greetedAt || null,
      });

      // Fire-and-forget: the update handler must stay responsive, and the
      // delivery logs its own outcome.
      greetConnectedAccount(sock, entry);
    }

    if (connection === "close") {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const message = String(lastDisconnect?.error?.message || "");
      entry.sock = null;

      if (entry.closedByUser) {
        syncStatus(entry, "disconnected", {}, "Session disconnected by the owner.");
        return;
      }

      // Another WhatsApp Web / bot instance claimed the account. Wiping
      // credentials would break the session for everyone, so keep them.
      const conflict =
        statusCode === DisconnectReason.connectionReplaced ||
        statusCode === 440 ||
        /conflict|replaced/i.test(message);
      if (conflict) {
        entry.conflicts = (entry.conflicts || 0) + 1;

        // A deploy starts the new instance while the old one still holds the
        // same credentials, so the account is briefly claimed twice. The loser
        // is gone within seconds — retry before declaring the session dead.
        if (entry.conflicts <= 3) {
          syncStatus(
            entry,
            "reconnecting",
            { lastError: "Another linked device took over this WhatsApp account. Retrying." },
            "Session conflict — retrying.",
          );
          logger.warn("session conflict — retrying", {
            sessionKey: entry.sessionKey,
            conflicts: entry.conflicts,
          });
          await delay(20_000);
          if (entry.closedByUser || entry.sock) return;
          openSocket(entry).catch((error) => {
            stats.errors += 1;
            syncStatus(entry, "failed", { lastError: error.message }, "Reconnect failed.");
            logger.error("reconnect failed", { sessionKey: entry.sessionKey, error: error.message });
          });
          return;
        }

        syncStatus(
          entry,
          "failed",
          { lastError: "Another linked device took over this WhatsApp account. Close the other session, then reconnect." },
          "Session conflict: another device took over this WhatsApp account.",
        );
        logger.warn("session conflict — not reconnecting", {
          sessionKey: entry.sessionKey,
          conflicts: entry.conflicts,
        });
        return;
      }

      // Logged out from the phone: the stored credentials are dead. Remove them
      // so the number can be linked again, and allow a fresh pairing code.
      if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
        entry.registered = false;
        entry.greetedAt = null;
        try {
          fs.rmSync(sessionDir(entry.sessionKey), { recursive: true, force: true });
        } catch (error) {
          logger.warn("logged-out credentials cleanup failed", { error: error.message });
        }
        syncStatus(
          entry,
          "failed",
          { lastError: "Logged out from WhatsApp. Link this number again." },
          "Logged out from WhatsApp.",
        );
        logger.warn("session logged out", { sessionKey: entry.sessionKey });
        return;
      }

      stats.reconnects += 1;
      entry.reconnects += 1;
      syncStatus(
        entry,
        "reconnecting",
        { lastError: message || `Connection closed (${statusCode ?? "unknown"})` },
        "Connection closed — reconnecting.",
      );

      // 515 means "restart required" — reconnect immediately.
      await delay(statusCode === 515 ? 400 : 2500);
      if (entry.closedByUser || entry.sock) return;
      openSocket(entry).catch((error) => {
        stats.errors += 1;
        syncStatus(entry, "failed", { lastError: error.message }, "Reconnect failed.");
        logger.error("reconnect failed", { sessionKey: entry.sessionKey, error: error.message });
      });
    }
  });

  // Deduplicate re-delivered upserts, while still accepting commands typed
  // from the linked phone. Those self-authored commands commonly arrive as append.
  entry.recentMessageIds ||= new Map();
  sock.ev.on("messages.upsert", async (payload) => {
    if (entry.sock !== sock) return;
    const messages = Array.isArray(payload?.messages) ? payload.messages : [];
    for (const msg of messages) {
      if (!msg?.message || !msg?.key?.remoteJid) continue;

      const outgoingPhoneMessage = payload.type === "append" && msg.key.fromMe;
      if (payload.type !== "notify" && !outgoingPhoneMessage) continue;

      if (outgoingPhoneMessage) {
        const timestamp = Number(msg.messageTimestamp || 0);
        // Never replay old synced messages as commands after a restart.
        if (timestamp && Date.now() - timestamp * 1000 > 120_000) continue;
      }

      messageCache.remember(msg);

      const messageId = msg.key.id;
      if (messageId) {
        const now = Date.now();
        for (const [key, seenAt] of entry.recentMessageIds) {
          if (now - seenAt > 10 * 60_000) entry.recentMessageIds.delete(key);
        }
        const dedupeKey = `${msg.key.remoteJid}::${messageId}`;
        if (entry.recentMessageIds.has(dedupeKey)) continue;
        entry.recentMessageIds.set(dedupeKey, now);
        while (entry.recentMessageIds.size > 2_000) {
          entry.recentMessageIds.delete(entry.recentMessageIds.keys().next().value);
        }
      }

      // Status updates are not chats: they are handled by the status module.
      if (msg.key.remoteJid === "status@broadcast") {
        await handleStatus(sock, msg, entry).catch((error) =>
          logger.warn("status handling failed", { error: error.message }),
        );
        continue;
      }

      if (!shouldProcessMessage(msg, (chatId, id) => isTracked(entry.sessionKey, chatId, id))) {
        continue;
      }
      try {
        await handleMessage(sock, msg, entry);
      } catch (error) {
        stats.errors += 1;
        logger.error("message handler failed", {
          sessionKey: entry.sessionKey,
          error: error.message,
        });
      }
    }
  });

  return sock;
}

// Waits until the underlying websocket is open, so requestPairingCode cannot race it.
async function waitForSocketOpen(sock, timeoutMs = 12_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (sock?.ws?.isOpen === true) return true;
    await delay(250);
  }
  return false;
}

export async function requestPairingCodeFor(entry, phone) {
  const sock = entry.sock;
  if (!sock) throw new Error("The socket is not ready yet. Try again in a moment.");
  if (entry.registered) throw new Error("This session is already linked. Use reconnect instead.");

  if (!(await waitForSocketOpen(sock))) {
    throw new Error("WhatsApp socket did not open in time. Try requesting a new pairing code.");
  }

  const raw = await sock.requestPairingCode(phone);
  const code = raw?.match(/.{1,4}/g)?.join("-") || raw;
  entry.code = code;
  entry.codeExpiresAt = new Date(Date.now() + config.limits.pairingTtlMs).toISOString();
  stats.pairings += 1;
  setStatus(entry, "waiting_pairing");
  logger.info("pairing code issued", { sessionKey: entry.sessionKey });
  return { code, expiresAt: entry.codeExpiresAt };
}

export async function closeSocket(entry, { logout = false } = {}) {
  entry.closedByUser = true;
  const sock = entry.sock;
  entry.sock = null;
  if (!sock) return;
  try {
    if (logout) await sock.logout();
    else sock.end(undefined);
  } catch (error) {
    logger.warn("socket close failed", { error: error.message });
  }
}