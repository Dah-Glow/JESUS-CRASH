import { createHmac } from "node:crypto";
import path from "node:path";
import pino from "pino";
import QRCode from "qrcode";
import {
  Browsers,
  DisconnectReason,
  delay,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  makeWASocket,
} from "@whiskeysockets/baileys";
import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { deliverConnectedMessage } from "./lib/connected-message.js";
import { shouldCacheMessageUpsert, shouldProcessMessage } from "./lib/message-routing.js";
import { reportConnection } from "./lib/report.js";
import { isTracked, trackSent } from "./lib/bot-state.js";
import { handleStatus } from "./lib/autostatus.js";
import { ensureDir, maskPhone, sessionDir, setStatus, stats } from "./store.js";
import { handleMessage } from "./commands/index.js";
import { createMessageCache, resolveMessageKeyAliases } from "./lib/message-cache.js";
import { getState } from "./lib/bot-state.js";
import { MAX_AUTO_RECONNECT_ATTEMPTS, reconnectDelayMs, serializeSessionOperation } from "./lib/session-lifecycle.js";
import { closeAuthStore, openSessionAuthState } from "./lib/auth-state.js";
import { recordConnected, recordDisconnected, recordMessage, recordError } from "./lib/bot-statistics.js";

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
    recordError(entry.sessionKey);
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
    recordError(entry.sessionKey);
    logger.error("qr render failed", { error: error.message });
  }
}

async function openSocketUnlocked(entry) {
  // A logged-out device needs an explicit owner reset/relink; never recreate
  // an identity automatically from a failed persisted session.
  if (entry.requiresRelink) {
    throw new Error("WhatsApp removed this linked device. Explicitly delete this session, then pair the number again.");
  }

  // All open/close operations are serialized per session by the exported wrapper.
  if (entry.sock) return entry.sock;
  entry.manualReconnectRequired = false;

  const dir = ensureDir(sessionDir(entry.sessionKey));
  const authState = await openSessionAuthState(entry, dir);
  const { state, saveCreds, close } = authState;
  entry.authStoreClose = close;
  // Keep the retry cache on the session entry so it survives socket reconnects.
  const messageCache = entry.messageCache || createMessageCache({
    storageDir: path.join(dir, "message-cache"),
    ttlMs: 24 * 60 * 60 * 1000,
    maxEntries: 1000,
  });
  entry.messageCache = messageCache;
  try {
    await messageCache.ready;
  } catch (error) {
    await closeAuthStore(entry).catch(() => {});
    throw error;
  }

  let version;
  try {
    ({ version } = await fetchLatestBaileysVersion());
  } catch {
    version = undefined;
  }

  let sock;
  try {
    sock = makeWASocket({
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
    maxMsgRetryCount: 5,
    syncFullHistory: false,
    // Baileys' native cache handles recent outgoing retry receipts. The auth
    // key store persists v7.2+ message-secret entries across restarts.
    recentMessageCache: { maxMessages: 512, ttlMs: 12 * 60 * 60 * 1000 },
    // getMessage is also a fallback for message-secret/poll and older-message
    // lookups. The cache enforces an exact fromMe-aware key match; Baileys v7.3.1
    // itself limits retry-receipt resends to messages sent by this device.
    getMessage: async (key) => {
      const aliases = await resolveMessageKeyAliases(key, sock?.signalRepository?.lidMapping);
      for (const candidate of aliases) {
        const message = await messageCache.get(candidate);
        if (message) return message;
      }
      logger.warn("Baileys message lookup cache miss", {
        sessionKey: entry.sessionKey,
        messageId: key?.id || null,
        fromMe: typeof key?.fromMe === "boolean" ? key.fromMe : null,
        chatRef: protectChatId(entry, key?.remoteJid),
        hasRemoteJidAlt: Boolean(key?.remoteJidAlt),
        hasParticipant: Boolean(key?.participant),
        hasParticipantAlt: Boolean(key?.participantAlt),
        lidMappingAvailable: Boolean(sock?.signalRepository?.lidMapping),
      });
      return undefined;
    },
    });
  } catch (error) {
    entry.authStoreClose = null;
    try { await close(); } catch { /* preserve the original socket error */ }
    throw error;
  }

  entry.sock = sock;
  entry.registered = Boolean(state.creds?.registered);
  entry.closedByUser = false;

  // Remember every message the bot sends, so `.clearall` can revoke its own
  // output later instead of guessing at message ids.
  const rawSendMessage = sock.sendMessage.bind(sock);
  sock.sendMessage = async (jid, content, options) => {
    const startedAt = Date.now();
    const sendContext = {
      sessionKey: entry.sessionKey,
      chatRef: protectChatId(entry, jid),
      chatType: String(jid || "").endsWith("@g.us") ? "group" : "direct-or-other",
      socketOpen: sock?.ws?.isOpen === true,
    };
    logger.info("outgoing WhatsApp message send started", sendContext);
    try {
      const result = await rawSendMessage(jid, content, options);
      let cacheStored = false;
      try {
        cacheStored = await messageCache.remember(result);
      } catch (cacheError) {
        logger.warn("sent message cache persistence failed", {
          sessionKey: entry.sessionKey,
          messageId: result?.key?.id || null,
          error: String(cacheError?.message || cacheError).slice(0, 200),
        });
      }
      try {
        if (result?.key?.id) trackSent(entry.sessionKey, result.key.remoteJid || jid, result.key);
      } catch {
        /* tracking must never break a send */
      }
      logger.info("outgoing WhatsApp message accepted by socket; awaiting receipts", {
        ...sendContext,
        messageId: result?.key?.id || null,
        cacheStored,
        elapsedMs: Date.now() - startedAt,
        recipientDeliveryConfirmed: false,
      });
      return result;
    } catch (error) {
      logger.error("outgoing WhatsApp message send failed", {
        ...sendContext,
        elapsedMs: Date.now() - startedAt,
        errorName: error?.name || "Error",
        error: String(error?.message || error).slice(0, 240),
      });
      throw error;
    }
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

  // Serialize credential snapshots so overlapping creds.update events cannot
  // race writes to the same per-session SQLite database.
  sock.ev.on("creds.update", () => {
    const previousSave = entry.authSavePromise || Promise.resolve();
    const currentSave = previousSave.catch(() => {}).then(() => saveCreds());
    entry.authSavePromise = currentSave.catch((error) => {
      logger.error("WhatsApp credential persistence failed", {
        sessionKey: entry.sessionKey,
        error: String(error?.message || error).slice(0, 240),
      });
    });
  });

  sock.ev.on("messages.update", (updates) => {
    if (entry.sock !== sock || !Array.isArray(updates)) return;
    for (const item of updates) {
      const key = item?.key;
      const status = item?.update?.status;
      if (!key?.fromMe || !key.id || status === undefined || status === null) continue;
      const originalReactionMessageId = entry.reactionDeliveries?.get(key.id);
      if (originalReactionMessageId) {
        logger.info("WhatsApp reaction delivery status update", {
          sessionKey: entry.sessionKey,
          originalMessageId: originalReactionMessageId,
          reactionMessageId: key.id,
          chatRef: protectChatId(entry, key.remoteJid || key.remoteJidAlt),
          status,
          statusName: ["ERROR", "PENDING", "SERVER_ACK", "DELIVERY_ACK", "READ", "PLAYED"][status] || "UNKNOWN",
          recipientDeliveryConfirmed: status >= 3,
          recipientReadConfirmed: status >= 4,
        });
      }
      logger.info("WhatsApp outgoing message status update", {
        sessionKey: entry.sessionKey,
        messageId: key.id,
        chatRef: protectChatId(entry, key.remoteJid || key.remoteJidAlt),
        status,
        statusName: ["ERROR", "PENDING", "SERVER_ACK", "DELIVERY_ACK", "READ", "PLAYED"][status] || "UNKNOWN",
        recipientDeliveryConfirmed: status >= 3,
        recipientReadConfirmed: status >= 4,
      });
    }
  });

  sock.ev.on("message-receipt.update", (updates) => {
    if (entry.sock !== sock || !Array.isArray(updates)) return;
    for (const item of updates) {
      const key = item?.key;
      const receipt = item?.receipt || {};
      if (!key?.fromMe || !key.id) continue;
      const originalReactionMessageId = entry.reactionDeliveries?.get(key.id);
      if (originalReactionMessageId) {
        logger.info("WhatsApp reaction per-recipient receipt", {
          sessionKey: entry.sessionKey,
          originalMessageId: originalReactionMessageId,
          reactionMessageId: key.id,
          chatRef: protectChatId(entry, key.remoteJid || key.remoteJidAlt),
          recipientRef: protectChatId(entry, receipt.userJid),
          deliveredAt: receipt.receiptTimestamp || null,
          readAt: receipt.readTimestamp || null,
          playedAt: receipt.playedTimestamp || null,
          recipientDeliveryConfirmed: Boolean(receipt.receiptTimestamp),
          recipientReadConfirmed: Boolean(receipt.readTimestamp),
        });
      }
      logger.info("WhatsApp per-recipient receipt", {
        sessionKey: entry.sessionKey,
        messageId: key.id,
        chatRef: protectChatId(entry, key.remoteJid || key.remoteJidAlt),
        recipientRef: protectChatId(entry, receipt.userJid),
        deliveredAt: receipt.receiptTimestamp || null,
        readAt: receipt.readTimestamp || null,
        playedAt: receipt.playedTimestamp || null,
        recipientDeliveryConfirmed: Boolean(receipt.receiptTimestamp),
        recipientReadConfirmed: Boolean(receipt.readTimestamp),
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

    const { connection, lastDisconnect, qr, isNewLogin, loginFailure } = update;

    if (loginFailure) {
      logger.error("WhatsApp login failure", {
        sessionKey: entry.sessionKey,
        kind: loginFailure.kind || "unknown",
        reason: String(loginFailure.reason || "").slice(0, 160),
        code: loginFailure.code ?? null,
      });
    }

    if (qr) await renderQr(entry, qr);

    if (isNewLogin) {
      logger.info("new login registered", { sessionKey: entry.sessionKey });
    }

    if (connection === "open") {
      entry.registered = true;
      entry.conflicts = 0;
      entry.consecutiveReconnects = 0;
      // The socket is authoritative for the linked number: a QR session has no
      // phone on the record until this point.
      const linkedPhone = String(sock.user?.id || "").split(":")[0].split("@")[0].replace(/\D/g, "");
      if (linkedPhone) entry.phone = linkedPhone;
      recordConnected(entry.sessionKey);\n      syncStatus(entry, "connected", {}, "WhatsApp connection opened.");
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
      await serializeSessionOperation(entry, async () => {
        if (entry.sock !== sock) return;
      recordDisconnected(entry.sessionKey);\n      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const message = String(lastDisconnect?.error?.message || "");
      entry.sock = null;
      try {
        await closeAuthStore(entry);
      } catch (error) {
        entry.manualReconnectRequired = true;
        syncStatus(entry, "failed", {
          lastError: "Authentication database did not close cleanly. Automatic reconnect stopped to prevent simultaneous access to session keys.",
        }, "Authentication store close failed; manual investigation required.");
        logger.error("auth store flush after disconnect failed; reconnect stopped", {
          sessionKey: entry.sessionKey,
          statusCode: statusCode ?? null,
          error: String(error?.message || error).slice(0, 200),
        });
        return;
      }
      await entry.messageCache?.flush?.().catch((error) => {
        logger.warn("message cache flush after disconnect failed", {
          sessionKey: entry.sessionKey,
          error: String(error?.message || error).slice(0, 200),
        });
      });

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
        entry.manualReconnectRequired = true;
        entry.code = null;
        entry.codeExpiresAt = null;
        const message = "Another WhatsApp Web or linked-device connection took over this session (440). Close the competing connection, then use the owner's manual Reconnect action. Automatic retries are stopped to prevent session contention.";
        syncStatus(entry, "failed", { lastError: message }, "Session conflict: manual action required.");
        logger.error("session conflict detected; automatic reconnect stopped", {
          sessionKey: entry.sessionKey,
          statusCode: statusCode ?? null,
          conflicts: entry.conflicts,
        });
        return;
      }

      // A confirmed logout requires a new pairing. Preserve the auth directory
      // for inspection; do not silently erase identity or Signal keys.
      if (statusCode === DisconnectReason.loggedOut || statusCode === 401 || statusCode === 516) {
        entry.registered = false;
        entry.requiresRelink = true;
        entry.manualReconnectRequired = true;
        entry.code = null;
        entry.codeExpiresAt = null;
        syncStatus(
          entry,
          "failed",
          { lastError: "WhatsApp removed this linked device. Credentials were preserved. The owner must explicitly delete this session and link it again." },
          "WhatsApp logged this linked device out; manual relinking is required.",
        );
        logger.error("WhatsApp session requires explicit relinking", {
          sessionKey: entry.sessionKey,
          statusCode: statusCode ?? null,
          credentialsPreserved: true,
        });
        return;
      }

      if (statusCode === 403 || statusCode === 411) {
        entry.manualReconnectRequired = true;
        entry.code = null;
        entry.codeExpiresAt = null;
        const message = statusCode === 411
          ? "WhatsApp reported a multi-device mismatch (411). Review linked devices, then use manual reconnect."
          : "WhatsApp refused this linked device (403). Review the account in the official WhatsApp app, then use manual reconnect.";
        syncStatus(entry, "failed", { lastError: message }, "WhatsApp refused the connection; manual action required.");
        logger.error("non-retryable WhatsApp connection refusal", {
          sessionKey: entry.sessionKey,
          statusCode,
        });
        return;
      }

      stats.reconnects += 1;
      entry.reconnects += 1;
      entry.consecutiveReconnects = (entry.consecutiveReconnects || 0) + 1;
      if (entry.consecutiveReconnects > MAX_AUTO_RECONNECT_ATTEMPTS) {
        entry.manualReconnectRequired = true;
        const reason = `WhatsApp could not reconnect after ${MAX_AUTO_RECONNECT_ATTEMPTS} automatic attempts. The session and encryption keys were preserved; use the owner's manual Reconnect action or relink only if WhatsApp logged the device out.`;
        syncStatus(entry, "failed", { lastError: reason }, "Automatic recovery stopped; owner action required.");
        logger.error("WhatsApp reconnect retry limit reached", {
          sessionKey: entry.sessionKey,
          attempts: entry.consecutiveReconnects,
          lastStatusCode: statusCode ?? null,
        });
        return;
      }
      const retryDelayMs = reconnectDelayMs(entry.consecutiveReconnects, statusCode);
      syncStatus(
        entry,
        "reconnecting",
        { lastError: message || `Connection closed (${statusCode ?? "unknown"})` },
        "Connection closed — reconnecting.",
      );
      logger.warn("WhatsApp transient disconnect; bounded reconnect scheduled", {
        sessionKey: entry.sessionKey,
        attempt: entry.consecutiveReconnects,
        maxAttempts: MAX_AUTO_RECONNECT_ATTEMPTS,
        retryDelayMs,
        statusCode: statusCode ?? null,
      });

      await delay(retryDelayMs);
      if (entry.closedByUser || entry.sock) return;
      openSocket(entry).catch((error) => {
        stats.errors += 1;
    recordError(entry.sessionKey);
        syncStatus(entry, "failed", { lastError: error.message }, "Reconnect failed.");
        logger.error("reconnect failed", { sessionKey: entry.sessionKey, error: error.message });
      });
      });
    }
  });

  // Persist history-sync messages too. Baileys may later ask getMessage for
  // an older parent message when resolving an encrypted add-on or retry.
  sock.ev.on("messaging-history.set", async ({ messages = [] } = {}) => {
    if (entry.sock !== sock || !Array.isArray(messages)) return;
    for (const message of messages) {
      if (!message?.key?.remoteJid || !message?.message) continue;
      await messageCache.remember(message).catch((error) => {
        logger.warn("history message cache persistence failed", {
          sessionKey: entry.sessionKey,
          messageId: message.key.id || null,
          error: String(error?.message || error).slice(0, 200),
        });
      });
    }
    logger.info("WhatsApp history messages cached for exact fallback lookups", {
      sessionKey: entry.sessionKey,
      count: messages.length,
    });
  });

  // Deduplicate re-delivered upserts, while still accepting commands typed
  // from the linked phone. Those self-authored commands commonly arrive as append.
  entry.recentMessageIds ||= new Map();
  sock.ev.on("messages.upsert", async (payload) => {
    if (entry.sock !== sock) return;
    const messages = Array.isArray(payload?.messages) ? payload.messages : [];
    logger.info("WhatsApp messages.upsert received", {
      sessionKey: entry.sessionKey,
      upsertType: payload?.type || "unknown",
      messageCount: messages.length,
      incomingCount: messages.filter((item) => item?.key?.fromMe === false).length,
      outgoingCount: messages.filter((item) => item?.key?.fromMe === true).length,
      missingDirectionCount: messages.filter((item) => typeof item?.key?.fromMe !== "boolean").length,
      jidTypes: [...new Set(messages.map((item) => {
        const jid = String(item?.key?.remoteJid || "");
        return jid.endsWith("@g.us") ? "group" : jid.endsWith("@lid") ? "lid" : jid.endsWith("@s.whatsapp.net") ? "pn" : jid ? "other" : "missing";
      }))],
    });
    for (const msg of messages) {
      if (!msg?.message || !msg?.key?.remoteJid) continue;

      const phoneRetryResend = Boolean(msg.requestId);
      if (!shouldCacheMessageUpsert(payload.type, msg)) continue;

      // A requested retry copy may represent an old original message. Persist
      // it before the stale-command guard, then never execute it as a command.
      await messageCache.remember(msg).catch((cacheError) => {
        logger.warn("received or retry message cache persistence failed", {
          sessionKey: entry.sessionKey,
          messageId: msg.key.id || null,
          requestIdPresent: phoneRetryResend,
          error: String(cacheError?.message || cacheError).slice(0, 200),
        });
      });
      if (phoneRetryResend) continue;

      if (payload.type === "append") {
        const timestamp = Number(msg.messageTimestamp || 0);
        // Append may contain live messages from either WhatsApp app as well as
        // old history. Accept recent append events regardless of fromMe, while
        // preventing old synchronized history from being replayed as commands.
        if (timestamp && Date.now() - timestamp * 1000 > 120_000) continue;
      }

      recordMessage(entry.sessionKey);\n      const messageId = msg.key.id;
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
    recordError(entry.sessionKey);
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

async function closeSocketUnlocked(entry, { logout = false } = {}) {
  entry.closedByUser = true;
  const sock = entry.sock;
  entry.sock = null;

  if (sock) {
    try {
      if (logout) await sock.logout();
      else sock.end(undefined);
    } catch (error) {
      logger.warn("socket close failed", { sessionKey: entry.sessionKey, error: error.message });
    }
  }

  await entry.messageCache?.flush?.().catch((error) => {
    logger.warn("message cache flush failed", { sessionKey: entry.sessionKey, error: error.message });
  });
  await closeAuthStore(entry);
}

export function openSocket(entry) {
  return serializeSessionOperation(entry, () => openSocketUnlocked(entry));
}

export function closeSocket(entry, options = {}) {
  return serializeSessionOperation(entry, () => closeSocketUnlocked(entry, options));
}

function protectChatId(entry, jid) {
  if (!jid) return null;
  const salt = config.secret || entry.sessionKey;
  return createHmac("sha256", salt).update(String(jid)).digest("hex").slice(0, 20);
}