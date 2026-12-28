import { createHmac, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { rename, rm } from "node:fs/promises";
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
  migrateAuthState,
  useMultiFileAuthState,
  useSqliteAuthState,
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
import { serializeSessionOperation } from "./lib/session-lifecycle.js";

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

async function closeAuthStore(entry) {
  await entry.authSavePromise?.catch(() => {});
  const close = entry.authStoreClose;
  entry.authStoreClose = null;
  if (typeof close !== "function") return;
  try {
    await close();
  } catch (error) {
    logger.error("SQLite authentication store close failed", {
      sessionKey: entry.sessionKey,
      error: String(error?.message || error).slice(0, 200),
    });
    throw error;
  }
}

async function openSessionAuthState(entry, sessionDirPath) {
  const dbPath = path.join(sessionDirPath, "auth.sqlite");
  const legacyCredsPath = path.join(sessionDirPath, "creds.json");
  const hasSqlite = existsSync(dbPath);
  const hasLegacyCredentials = existsSync(legacyCredsPath);

  if (hasSqlite) {
    const current = await useSqliteAuthState({ dbPath });
    if (current.state.creds?.registered || !hasLegacyCredentials) {
      logger.info("SQLite WhatsApp auth state opened", {
        sessionKey: entry.sessionKey,
        store: "sqlite",
        migrated: false,
        registered: Boolean(current.state.creds?.registered),
      });
      return current;
    }
    // A previous interrupted migration may have left an empty database. Never
    // merge it blindly with a live legacy account; migrate into a fresh temp DB.
    await current.close();
  }

  if (hasLegacyCredentials) {
    const legacy = await useMultiFileAuthState(sessionDirPath);
    if (legacy.state.creds?.registered) {
      const temporaryDbPath = path.join(sessionDirPath, `auth.migrating-${randomUUID()}.sqlite`);
      let temporary;
      try {
        temporary = await useSqliteAuthState({ dbPath: temporaryDbPath });
        const migrated = await migrateAuthState({
          from: legacy.state,
          to: temporary.state,
          skipExisting: false,
        });
        if (!migrated.verified) {
          throw new Error(`Legacy auth migration verification failed: ${migrated.warnings?.length || 0} warning(s).`);
        }
        await temporary.saveCreds();
        const registered = Boolean(temporary.state.creds?.registered);
        if (!registered) {
          throw new Error("Migrated auth store did not retain the registered WhatsApp identity.");
        }
        await temporary.close();
        temporary = null;

        if (hasSqlite) {
          const backupPath = path.join(sessionDirPath, `auth.pre-migration-${Date.now()}.sqlite`);
          await rename(dbPath, backupPath);
        }
        await rename(temporaryDbPath, dbPath);
        logger.info("legacy WhatsApp auth state migrated and verified", {
          sessionKey: entry.sessionKey,
          store: "sqlite",
          registered: true,
          counts: migrated.counts || null,
          legacyFilesPreserved: true,
        });
        return await useSqliteAuthState({ dbPath });
      } catch (error) {
        if (temporary) await temporary.close().catch(() => {});
        await rm(temporaryDbPath, { force: true }).catch(() => {});
        await rm(`${temporaryDbPath}-wal`, { force: true }).catch(() => {});
        await rm(`${temporaryDbPath}-shm`, { force: true }).catch(() => {});
        logger.error("legacy WhatsApp auth migration failed; source session preserved", {
          sessionKey: entry.sessionKey,
          error: String(error?.message || error).slice(0, 240),
          legacyFilesPreserved: true,
        });
        throw error;
      }
    }
  }

  const fresh = await useSqliteAuthState({ dbPath });
  logger.info("new SQLite WhatsApp auth state opened", {
    sessionKey: entry.sessionKey,
    store: "sqlite",
    registered: Boolean(fresh.state.creds?.registered),
  });
  return fresh;
}

// Opens (or reopens) the Baileys socket for an entry. Credentials are reused —
// the session directory is never wiped here.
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
  await messageCache.ready;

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
      const message = await messageCache.get(key);
      if (!message) {
        logger.warn("Baileys message lookup cache miss", {
          sessionKey: entry.sessionKey,
          messageId: key?.id || null,
          fromMe: typeof key?.fromMe === "boolean" ? key.fromMe : null,
          chatRef: protectChatId(entry, key?.remoteJid),
          hasRemoteJidAlt: Boolean(key?.remoteJidAlt),
          hasParticipant: Boolean(key?.participant),
          hasParticipantAlt: Boolean(key?.participantAlt),
        });
      }
      return message;
    },
    });
  } catch (error) {
    entry.authStoreClose = null;
    await close().catch(() => {});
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
  // race writes to the same multi-file auth directory.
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
      await closeAuthStore(entry).catch((error) => {
        logger.error("auth store flush after disconnect failed", {
          sessionKey: entry.sessionKey,
          statusCode: statusCode ?? null,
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
    for (const msg of messages) {
      if (!msg?.message || !msg?.key?.remoteJid) continue;

      const outgoingPhoneMessage = payload.type === "append" && msg.key.fromMe;
      if (payload.type !== "notify" && !outgoingPhoneMessage) continue;

      if (outgoingPhoneMessage) {
        const timestamp = Number(msg.messageTimestamp || 0);
        // Never replay old synced messages as commands after a restart.
        if (timestamp && Date.now() - timestamp * 1000 > 120_000) continue;
      }

      await messageCache.remember(msg).catch((cacheError) => {
        logger.warn("received message cache persistence failed", {
          sessionKey: entry.sessionKey,
          messageId: msg.key.id || null,
          error: String(cacheError?.message || cacheError).slice(0, 200),
        });
      });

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