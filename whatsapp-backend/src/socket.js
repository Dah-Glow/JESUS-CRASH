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
import { ensureDir, sessionDir, setStatus, stats } from "./store.js";
import { handleMessage } from "./commands/index.js";

const silent = pino({ level: "fatal" }).child({ level: "fatal" });

// Sessions whose confirmation is being delivered right now.
const greeting = new Set();

// One confirmation per newly linked session. `greetedAt` is written only after
// sendMessage resolves, so a failure is retried on the next successful open
// instead of being marked as done.
async function greetConnectedAccount(sock, entry) {
  if (entry.greetedAt) return;
  if (greeting.has(entry.sessionKey)) return;
  greeting.add(entry.sessionKey);

  try {
    if (entry.sock !== sock) {
      logger.warn("connection confirmation aborted: socket was replaced", { sessionKey: entry.sessionKey });
      return;
    }
    const sent = await deliverConnectedMessage(sock, entry);
    if (!sent) return;
    entry.greetedAt = new Date().toISOString();
    setStatus(entry, "connected");
  } catch (error) {
    stats.errors += 1;
    logger.error("connection confirmation failed", {
      sessionKey: entry.sessionKey,
      error: error.message,
      detail: String(error?.output?.payload?.message || error?.stack || "").slice(0, 300),
    });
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
  });

  entry.sock = sock;
  entry.registered = Boolean(state.creds?.registered);
  entry.closedByUser = false;

  sock.ev.on("creds.update", saveCreds);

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
      setStatus(entry, "connected");
      logger.info("whatsapp connection opened", {
        sessionKey: entry.sessionKey,
        socketUser: sock.user?.id || null,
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
        setStatus(entry, "disconnected");
        return;
      }

      // Another WhatsApp Web / bot instance claimed the account. Wiping
      // credentials would break the session for everyone, so keep them.
      const conflict =
        statusCode === DisconnectReason.connectionReplaced ||
        statusCode === 440 ||
        /conflict|replaced/i.test(message);
      if (conflict) {
        setStatus(entry, "failed", {
          lastError: "Another linked device took over this WhatsApp account. Close the other session, then reconnect.",
        });
        logger.warn("session conflict — not reconnecting", { sessionKey: entry.sessionKey });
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
        setStatus(entry, "failed", { lastError: "Logged out from WhatsApp. Link this number again." });
        logger.warn("session logged out", { sessionKey: entry.sessionKey });
        return;
      }

      stats.reconnects += 1;
      entry.reconnects += 1;
      setStatus(entry, "reconnecting", {
        lastError: message || `Connection closed (${statusCode ?? "unknown"})`,
      });

      // 515 means "restart required" — reconnect immediately.
      await delay(statusCode === 515 ? 400 : 2500);
      if (entry.closedByUser || entry.sock) return;
      openSocket(entry).catch((error) => {
        stats.errors += 1;
        setStatus(entry, "failed", { lastError: error.message });
        logger.error("reconnect failed", { sessionKey: entry.sessionKey, error: error.message });
      });
    }
  });

  sock.ev.on("messages.upsert", async (payload) => {
    if (entry.sock !== sock) return;
    if (payload.type !== "notify") return;
    for (const msg of payload.messages) {
      if (!msg?.message || msg.key?.fromMe) continue;
      try {
        await handleMessage(sock, msg, entry);
      } catch (error) {
        stats.errors += 1;
        logger.error("command handler failed", { error: error.message });
      }
    }
  });

  return sock;
}

// Waits until the underlying websocket is open, so requestPairingCode cannot race it.
async function waitForSocketOpen(sock, timeoutMs = 12_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const readyState = sock?.ws?.readyState;
    if (readyState === 1) return true;
    await delay(250);
  }
  return false;
}

export async function requestPairingCodeFor(entry, phone) {
  const sock = entry.sock;
  if (!sock) throw new Error("The socket is not ready yet. Try again in a moment.");
  if (entry.registered) throw new Error("This session is already linked. Use reconnect instead.");

  await waitForSocketOpen(sock);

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