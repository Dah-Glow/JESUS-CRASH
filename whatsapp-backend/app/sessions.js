import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState as loadMultiFileAuthState,
} from "@whiskeysockets/baileys";
import pino from "pino";
import { config } from "./runtime.js";

const logger = pino({ level: "silent" });

// One Baileys socket per user session. Credentials live only on this host,
// under sessions/<userId>/<ref>/ — never in the app database or public storage.
export class SessionManager {
  constructor({ onMessage, onEvent }) {
    this.sessions = new Map();
    this.onMessage = onMessage;
    this.onEvent = onEvent;
  }

  dirFor(session) {
    return path.join(config.sessionsDir, session.userId, session.ref);
  }

  get(ref) {
    return this.sessions.get(ref) || null;
  }

  byUser(userId) {
    return [...this.sessions.values()].filter((session) => session.userId === userId);
  }

  status(ref) {
    const session = this.sessions.get(ref);
    if (!session) return null;
    return {
      session_ref: session.ref,
      status: session.status,
      phone_number: session.phone,
      device_name: session.deviceName || null,
      last_connected_at: session.lastConnectedAt || null,
      error: session.error || null,
      pairing_code: session.pairingCode || null,
      expires_at: session.expiresAt || null,
    };
  }

  async startPairing({ userId, phone }) {
    // One live session per user keeps isolation simple and avoids duplicate sockets.
    for (const existing of this.byUser(userId)) {
      if (existing.status === "connected") {
        return { error: "ALREADY_CONNECTED", message: "This account already has a connected WhatsApp session." };
      }
      await this.cancel(existing.ref);
    }

    const session = {
      ref: randomUUID(),
      userId,
      phone,
      status: "connecting",
      sock: null,
      deviceName: null,
      lastConnectedAt: null,
      error: null,
      pairingCode: null,
      expiresAt: null,
      retries: 0,
      closing: false,
      credentialWrites: Promise.resolve(),
      reconnectTimer: null,
      listeners: null,
    };
    this.sessions.set(session.ref, session);
    await this.connect(session, { requestCode: true });
    return { session_ref: session.ref, phone_number: phone };
  }

  async connect(session, { requestCode = false } = {}) {
    const dir = this.dirFor(session);
    fs.mkdirSync(dir, { recursive: true });

    const { state, saveCreds } = await loadMultiFileAuthState(dir);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
      version,
      auth: state,
      logger,
      // The desktop browser string is what WhatsApp expects for the
      // "link with phone number" flow.
      browser: Browsers.macOS("Desktop"),
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
    });

    session.sock = sock;
    session.status = state.creds.registered ? "connecting" : "pending";

    const onCredsUpdate = () => {
      const write = session.credentialWrites.then(() => saveCreds());
      session.credentialWrites = write.catch((error) => {
        if (!session.closing) {
          session.status = "error";
          session.error = "Could not save WhatsApp session credentials.";
          console.error(`[session ${session.ref}] credential save failed:`, error.message);
        }
      });
      return session.credentialWrites;
    };
    const onConnectionUpdate = (update) => this.handleConnectionUpdate(session, update);
    const onMessagesUpsert = (payload) =>
      this.onMessage(session, payload).catch((error) => {
        console.error(`[session ${session.ref}] message handling failed:`, error.message);
      });
    session.listeners = { sock, onCredsUpdate, onConnectionUpdate, onMessagesUpsert };
    sock.ev.on("creds.update", onCredsUpdate);
    sock.ev.on("connection.update", onConnectionUpdate);
    sock.ev.on("messages.upsert", onMessagesUpsert);

    if (requestCode && !state.creds.registered) {
      await this.requestCode(session);
    }
  }

  // Baileys refuses a pairing request until the socket's websocket is open,
  // so wait for it instead of firing the request at a socket that is still
  // handshaking (that is what produced unusable codes).
  async waitForOpen(session, timeoutMs = 20000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (session.closing) return false;
      if (session.sock?.ws?.isOpen) return true;
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
    return Boolean(session.sock?.ws?.isOpen);
  }

  async requestCode(session) {
    if (session.sock?.authState?.creds?.registered) return null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (session.closing) return null;
      const open = await this.waitForOpen(session, attempt === 0 ? 20000 : 8000);
      if (!open) continue;

      try {
        const code = await session.sock.requestPairingCode(session.phone);
        session.pairingCode = code;
        session.status = "pending";
        session.error = null;
        session.expiresAt = new Date(Date.now() + config.pairingTtlMinutes * 60_000).toISOString();
        await this.onEvent({
          user_id: session.userId,
          session_ref: session.ref,
          status: "pending",
          message: `Pairing code ${code} generated for ${session.phone}`,
        });
        return code;
      } catch (error) {
        console.error(`[session ${session.ref}] pairing code attempt ${attempt + 1} failed:`, error.message);
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
    }

    session.status = "error";
    session.error = "Could not generate a pairing code. Try again.";
    await this.onEvent({
      user_id: session.userId,
      session_ref: session.ref,
      status: "error",
      message: session.error,
    });
    throw new Error(session.error);
  }

  async handleConnectionUpdate(session, update) {
    if (session.closing) return;
    const { connection, lastDisconnect } = update;

    if (connection === "open") {
      session.status = "connected";
      session.error = null;
      session.pairingCode = null;
      session.expiresAt = null;
      session.retries = 0;
      session.deviceName = session.sock?.user?.name || session.sock?.user?.id?.split(":")[0] || "WhatsApp";
      session.lastConnectedAt = new Date().toISOString();
      await this.onEvent({
        user_id: session.userId,
        session_ref: session.ref,
        status: "connected",
        message: "Session connected",
      });
      return;
    }

    if (connection === "close") {
      const statusCode = lastDisconnect?.error?.output?.statusCode;

      if (statusCode === DisconnectReason.loggedOut) {
        session.status = "disconnected";
        session.error = "This device was unlinked from WhatsApp.";
        await this.closeSession(session, { removeCredentials: true });
        this.sessions.delete(session.ref);
        await this.onEvent({
          user_id: session.userId,
          session_ref: session.ref,
          status: "disconnected",
          message: "Device unlinked from WhatsApp",
        });
        return;
      }

      // A socket that closes while pairing invalidates the code it handed out,
      // so the reconnect below asks for a fresh one instead of leaving the user
      // typing a dead code.
      const wasPairing = !session.sock?.authState?.creds?.registered;
      session.status = "connecting";
      session.retries += 1;
      const delay = Math.min(30_000, 1_000 * 2 ** Math.min(session.retries, 5));
      await this.onEvent({
        user_id: session.userId,
        session_ref: session.ref,
        status: "connecting",
        message: `Connection lost (${statusCode ?? "unknown"}). Reconnecting.`,
      });
      session.reconnectTimer = setTimeout(async () => {
        session.reconnectTimer = null;
        if (session.closing || this.sessions.get(session.ref) !== session) return;
        try {
          await this.connect(session);
          if (wasPairing && !session.sock?.authState?.creds?.registered) {
            await this.requestCode(session).catch(() => {});
          }
        } catch (error) {
          session.status = "error";
          session.error = "Could not reconnect the WhatsApp session.";
          console.error(`[session ${session.ref}] reconnect failed:`, error.message);
        }
      }, delay);
    }
  }

  async closeSession(session, { logout = false, removeCredentials = false } = {}) {
    session.closing = true;
    if (session.reconnectTimer) {
      clearTimeout(session.reconnectTimer);
      session.reconnectTimer = null;
    }

    const { sock, onCredsUpdate, onConnectionUpdate, onMessagesUpsert } = session.listeners || {};
    if (sock) {
      if (logout) {
        try {
          await sock.logout();
        } catch {
          /* already logged out */
        }
      }

      sock.ev.off("creds.update", onCredsUpdate);
      sock.ev.off("connection.update", onConnectionUpdate);
      sock.ev.off("messages.upsert", onMessagesUpsert);
      try {
        sock.end(undefined);
      } catch {
        /* socket already closed */
      }
    }

    await session.credentialWrites;
    if (removeCredentials) {
      fs.rmSync(this.dirFor(session), { recursive: true, force: true });
    }
    session.sock = null;
    session.listeners = null;
  }

  async reconnect(ref) {
    const session = this.sessions.get(ref);
    if (!session) return { error: "NOT_FOUND" };
    await this.closeSession(session);
    session.closing = false;
    session.status = "connecting";
    await this.connect(session);
    return { ok: true };
  }

  async disconnect(ref) {
    const session = this.sessions.get(ref);
    if (!session) return { error: "NOT_FOUND" };
    await this.closeSession(session, { logout: true, removeCredentials: true });
    this.sessions.delete(ref);
    return { ok: true };
  }

  async cancel(ref) {
    const session = this.sessions.get(ref);
    if (!session) return { ok: true };
    await this.closeSession(session, { removeCredentials: true });
    this.sessions.delete(ref);
    return { ok: true };
  }

  // Rebuild sockets for sessions that were live before a restart.
  async restore() {
    const root = path.resolve(config.sessionsDir);
    if (!fs.existsSync(root)) return 0;

    let restored = 0;
    for (const userId of fs.readdirSync(root)) {
      const userDir = path.join(root, userId);
      if (!fs.statSync(userDir).isDirectory()) continue;
      for (const ref of fs.readdirSync(userDir)) {
        const dir = path.join(userDir, ref);
        if (!fs.existsSync(path.join(dir, "creds.json"))) continue;
        const session = {
          ref,
          userId,
          phone: null,
          status: "connecting",
          sock: null,
          deviceName: null,
          lastConnectedAt: null,
          error: null,
          pairingCode: null,
          expiresAt: null,
          retries: 0,
          closing: false,
          credentialWrites: Promise.resolve(),
          reconnectTimer: null,
          listeners: null,
        };
        this.sessions.set(ref, session);
        try {
          await this.connect(session);
          restored += 1;
        } catch (error) {
          console.error(`[restore ${ref}] failed:`, error.message);
        }
      }
    }
    return restored;
  }

  liveCount() {
    return [...this.sessions.values()].filter((session) => session.status === "connected").length;
  }
}