import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState as loadMultiFileAuthState,
} from "baileys";
import pino from "pino";
import { config } from "./runtime.js";

const logger = pino({ level: "silent" });

// Never log a whole phone number: keep the country code and the last two
// digits so an operator can tell sessions apart without leaking the number.
function mask(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 5) return "number";
  return `${digits.slice(0, 3)}••••${digits.slice(-2)}`;
}

function reasonName(statusCode) {
  const entry = Object.entries(DisconnectReason).find(([, code]) => code === statusCode);
  return entry ? entry[0] : `code ${statusCode ?? "unknown"}`;
}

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
      linked: Boolean(session.sock?.authState?.creds?.registered),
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

    const session = this.newSession({ userId, phone, ref: randomUUID() });
    this.sessions.set(session.ref, session);
    await this.connect(session, { requestCode: true });
    return { session_ref: session.ref, phone_number: phone };
  }

  newSession({ userId, phone, ref }) {
    return {
      ref,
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
      connecting: false,
      codeRequest: null,
      credentialWrites: Promise.resolve(),
      reconnectTimer: null,
      listeners: null,
    };
  }

  async connect(session, { requestCode = false } = {}) {
    if (session.connecting) return;
    session.connecting = true;

    try {
      const dir = this.dirFor(session);
      fs.mkdirSync(dir, { recursive: true });

      const { state, saveCreds } = await loadMultiFileAuthState(dir);
      const { version } = await fetchLatestBaileysVersion();
      const registered = Boolean(state.creds?.registered);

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
      session.status = registered ? "connecting" : "pending";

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

      if (requestCode && !registered) {
        await this.requestCode(session);
      }
    } finally {
      session.connecting = false;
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
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    return Boolean(session.sock?.ws?.isOpen);
  }

  // Only ever one pairing request in flight per session: a second call
  // invalidates the code WhatsApp already handed out.
  async requestCode(session) {
    if (session.sock?.authState?.creds?.registered) return null;
    if (session.codeRequest) return session.codeRequest;

    session.codeRequest = (async () => {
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
            message: `Pairing code generated for ${mask(session.phone)}`,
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
    })().finally(() => {
      session.codeRequest = null;
    });

    return session.codeRequest;
  }

  // Flush anything Baileys still has in memory to the persistent disk before a
  // socket is replaced — losing these keys is what makes a linked device fail.
  async flushCredentials(session) {
    try {
      await session.credentialWrites;
    } catch {
      /* already reported by the write handler */
    }
  }

  scheduleReconnect(session, { delay, requestCode = false }) {
    if (session.closing) return;
    if (session.reconnectTimer) return;

    session.reconnectTimer = setTimeout(async () => {
      session.reconnectTimer = null;
      if (session.closing || this.sessions.get(session.ref) !== session) return;
      await this.flushCredentials(session);
      try {
        await this.connect(session, { requestCode });
      } catch (error) {
        session.status = "error";
        session.error = "Could not reconnect the WhatsApp session.";
        console.error(`[session ${session.ref}] reconnect failed:`, error.message);
      }
    }, delay);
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

    if (connection !== "close") return;

    const statusCode = lastDisconnect?.error?.output?.statusCode;
    const registered = Boolean(session.sock?.authState?.creds?.registered);

    // 515 (restartRequired) is what WhatsApp sends right after a device has
    // been linked: the pairing worked, the client only has to reconnect with
    // the credentials it just received. Deleting those credentials here is
    // exactly what made a successful link look like a failed one.
    if (statusCode === DisconnectReason.restartRequired) {
      session.status = "connecting";
      session.error = null;
      await this.flushCredentials(session);
      await this.onEvent({
        user_id: session.userId,
        session_ref: session.ref,
        status: "reconnect",
        message: registered
          ? "Device linked. Reconnecting with the saved credentials."
          : "WhatsApp asked for a restart. Reconnecting.",
      });
      this.scheduleReconnect(session, { delay: 400, requestCode: !registered });
      return;
    }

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

    if (
      statusCode === DisconnectReason.forbidden ||
      statusCode === DisconnectReason.multideviceMismatch ||
      statusCode === DisconnectReason.badSession
    ) {
      session.status = "error";
      session.error = `WhatsApp refused this session (${reasonName(statusCode)}). Link the device again.`;
      await this.closeSession(session, { removeCredentials: true });
      this.sessions.delete(session.ref);
      await this.onEvent({
        user_id: session.userId,
        session_ref: session.ref,
        status: "error",
        message: session.error,
      });
      return;
    }

    if (statusCode === DisconnectReason.connectionReplaced || statusCode === DisconnectReason.conflict) {
      session.status = "disconnected";
      session.error = "Another WhatsApp client took over this session.";
      await this.closeSession(session);
      await this.onEvent({
        user_id: session.userId,
        session_ref: session.ref,
        status: "disconnected",
        message: session.error,
      });
      return;
    }

    // Anything else is a transient drop: back off, reconnect, and only ask for
    // a fresh code when the pairing never completed (the old code is dead once
    // its socket closes).
    session.status = "connecting";
    session.retries += 1;
    const delay = Math.min(30_000, 1_000 * 2 ** Math.min(session.retries, 5));
    await this.flushCredentials(session);
    await this.onEvent({
      user_id: session.userId,
      session_ref: session.ref,
      status: "reconnect",
      message: `Connection lost (${reasonName(statusCode)}). Reconnecting.`,
    });
    this.scheduleReconnect(session, { delay, requestCode: !registered });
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

      if (onCredsUpdate) sock.ev.off("creds.update", onCredsUpdate);
      if (onConnectionUpdate) sock.ev.off("connection.update", onConnectionUpdate);
      if (onMessagesUpsert) sock.ev.off("messages.upsert", onMessagesUpsert);
      try {
        sock.end(undefined);
      } catch {
        /* socket already closed */
      }
    }

    await this.flushCredentials(session);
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
        const session = this.newSession({ userId, ref, phone: null });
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