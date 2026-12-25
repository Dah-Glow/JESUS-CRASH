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
import QRCode from "qrcode";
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

// A Baileys failure used to be logged as `error.message` which printed
// `undefined` for Boom/server errors. Capture everything that actually helps.
function describeError(error) {
  if (!error) {
    return { name: "UnknownError", message: "No error object was provided", code: null, status_code: null, cause: null, stack: null };
  }
  return {
    name: error.name || error.constructor?.name || typeof error,
    message: error.message ?? (typeof error === "string" ? error : JSON.stringify(error)),
    code: error.code ?? error.output?.payload?.code ?? null,
    status_code: error.output?.statusCode ?? error.statusCode ?? null,
    cause: error.cause ? String(error.cause?.message || error.cause) : null,
    stack: error.stack ? error.stack.split("\n").slice(0, 5).join(" | ") : null,
  };
}

function pairErrorFor(info) {
  const raw = `${info.message || ""} ${info.code || ""}`.toLowerCase();
  if (info.status_code === 429 || raw.includes("rate-overlimit") || raw.includes("rate limit")) {
    return "WhatsApp is rate-limiting pairing for this number. Wait a few minutes, then request a new code.";
  }
  if (info.status_code === 400 || raw.includes("bad-request")) {
    return "WhatsApp rejected this number for pairing. Check the country code and digits, then try again.";
  }
  if (info.status_code === 401 || info.status_code === 403) {
    return "WhatsApp refused the pairing request. Try again in a moment.";
  }
  if (raw.includes("connection closed") || raw.includes("connection terminated") || raw.includes("timed out")) {
    return "The WhatsApp connection closed before the code was issued. Reconnecting…";
  }
  return `WhatsApp could not issue a pairing code${info.message ? `: ${info.message}` : "."}`;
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

  newSession({ userId, phone, method, ref }) {
    return {
      ref,
      userId,
      phone: phone || null,
      method: method === "pair" ? "pair" : "qr",
      status: "pending",
      sock: null,
      registered: false,
      deviceName: null,
      lastConnectedAt: null,
      error: null,
      pairingCode: null,
      pairingCodeExpiresAt: null,
      qr: null,
      qrImage: null,
      qrExpiresAt: null,
      qrAnnounced: false,
      jobId: randomUUID(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      retries: 0,
      codeFailures: 0,
      closing: false,
      connecting: false,
      codeRequested: false,
      credentialWrites: Promise.resolve(),
      reconnectTimer: null,
      listeners: null,
    };
  }

  status(ref) {
    const session = this.sessions.get(ref);
    if (!session) return null;

    const qrLive =
      session.method === "qr" &&
      Boolean(session.qrImage) &&
      Boolean(session.qrExpiresAt) &&
      new Date(session.qrExpiresAt).getTime() > Date.now();

    return {
      session_ref: session.ref,
      job_id: session.jobId,
      method: session.method,
      status: session.status,
      phone_masked: mask(session.phone),
      phone_number: session.status === "connected" ? session.phone : null,
      device_name: session.deviceName || null,
      last_connected_at: session.lastConnectedAt || null,
      error: session.error || null,
      pairing_code: session.method === "pair" ? session.pairingCode : null,
      pairing_code_expires_at: session.method === "pair" ? session.pairingCodeExpiresAt : null,
      qr_image: qrLive ? session.qrImage : null,
      qr_expires_at: qrLive ? session.qrExpiresAt : null,
      linked: Boolean(session.registered),
      started_at: session.createdAt,
      updated_at: session.updatedAt,
    };
  }

  // Starts a connection job and returns immediately: the HTTP request must
  // never wait for a QR scan or a pairing code.
  async start({ userId, phone = null, method = "qr" }) {
    for (const existing of this.byUser(userId)) {
      if (existing.status === "connected") {
        return { error: "ALREADY_CONNECTED", message: "This account already has a connected WhatsApp session." };
      }
    }

    for (const existing of this.byUser(userId)) {
      await this.cancel(existing.ref);
    }

    const session = this.newSession({ userId, phone, method, ref: randomUUID() });
    this.sessions.set(session.ref, session);

    this.connect(session).catch(async (error) => {
      const info = describeError(error);
      console.error(`[session ${session.ref}] connect failed ${JSON.stringify(info)}`);
      session.status = "error";
      session.error = "Could not open a WhatsApp connection. Try again.";
      await this.emit(session, "error", session.error);
    });

    return {
      session_ref: session.ref,
      job_id: session.jobId,
      status: session.status,
      method: session.method,
    };
  }

  async emit(session, status, message) {
    session.updatedAt = new Date().toISOString();
    await this.onEvent({ user_id: session.userId, session_ref: session.ref, status, message });
  }

  async connect(session) {
    if (session.connecting) return;
    session.connecting = true;

    try {
      const dir = this.dirFor(session);
      fs.mkdirSync(dir, { recursive: true });

      const { state, saveCreds } = await loadMultiFileAuthState(dir);
      const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
      const registered = Boolean(state.creds?.registered);

      const sock = makeWASocket({
        version,
        auth: state,
        logger,
        browser: Browsers.macOS("Desktop"),
        markOnlineOnConnect: false,
        syncFullHistory: false,
        generateHighQualityLinkPreview: false,
      });

      session.sock = sock;
      session.registered = registered;
      session.status = registered ? "connecting" : "pending";
      session.codeRequested = false;

      const onCredsUpdate = () => {
        const write = session.credentialWrites.then(() => saveCreds());
        session.credentialWrites = write.catch((error) => {
          if (!session.closing) {
            session.status = "error";
            session.error = "Could not save WhatsApp session credentials.";
            console.error(`[session ${session.ref}] credential save failed:`, describeError(error).message);
          }
        });
        return session.credentialWrites;
      };
      const onConnectionUpdate = (update) => {
        this.handleConnectionUpdate(session, update).catch((error) => {
          console.error(`[session ${session.ref}] connection update failed:`, describeError(error).message);
        });
      };
      const onMessagesUpsert = (payload) =>
        this.onMessage(session, payload).catch((error) => {
          console.error(`[session ${session.ref}] message handling failed:`, describeError(error).message);
        });

      session.listeners = { sock, onCredsUpdate, onConnectionUpdate, onMessagesUpsert };
      sock.ev.on("creds.update", onCredsUpdate);
      sock.ev.on("connection.update", onConnectionUpdate);
      sock.ev.on("messages.upsert", onMessagesUpsert);
    } finally {
      session.connecting = false;
    }
  }

  async handleConnectionUpdate(session, update) {
    if (session.closing) return;

    // WhatsApp emits a qr on every handshake. In QR mode it is what the user
    // scans; in pairing mode it only means "the socket is ready, ask for a
    // code now" — requesting earlier is what produced unusable codes.
    if (update.qr) {
      await this.handleQr(session, update.qr);
      return;
    }

    if (update.connection === "open") {
      const jid = session.sock?.user?.id || "";
      const digits = jid.split("@")[0]?.split(":")[0]?.replace(/\D/g, "");
      if (digits) session.phone = digits;

      session.status = "connected";
      session.registered = true;
      session.error = null;
      session.pairingCode = null;
      session.pairingCodeExpiresAt = null;
      session.qr = null;
      session.qrImage = null;
      session.qrExpiresAt = null;
      session.retries = 0;
      session.codeFailures = 0;
      session.deviceName = session.sock?.user?.name || digits || "WhatsApp";
      session.lastConnectedAt = new Date().toISOString();
      await this.emit(session, "connected", `Session connected for ${mask(session.phone)}`);
      return;
    }

    if (update.connection !== "close") return;

    const statusCode = lastDisconnectCode(update);
    const registered = Boolean(session.sock?.authState?.creds?.registered) || session.registered;

    session.qr = null;
    session.qrImage = null;
    session.qrExpiresAt = null;
    session.qrAnnounced = false;
    session.pairingCode = null;
    session.pairingCodeExpiresAt = null;

    // 515 (restartRequired) is what WhatsApp sends right after a device has
    // been linked: the pairing worked, the client only has to reconnect with
    // the credentials it just received.
    if (statusCode === DisconnectReason.restartRequired) {
      session.status = "connecting";
      session.error = null;
      await this.flushCredentials(session);
      await this.emit(
        session,
        "reconnect",
        registered ? "Device linked. Reconnecting with the saved credentials." : "WhatsApp asked for a restart. Reconnecting."
      );
      this.scheduleReconnect(session, { delay: 400 });
      return;
    }

    if (statusCode === DisconnectReason.loggedOut) {
      session.status = "disconnected";
      session.error = "This device was unlinked from WhatsApp.";
      await this.closeSession(session, { removeCredentials: true });
      this.sessions.delete(session.ref);
      await this.emit(session, "disconnected", "Device unlinked from WhatsApp");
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
      await this.emit(session, "error", session.error);
      return;
    }

    if (statusCode === DisconnectReason.connectionReplaced || statusCode === DisconnectReason.conflict) {
      session.status = "disconnected";
      session.error = "Another WhatsApp client took over this session.";
      await this.closeSession(session);
      await this.emit(session, "disconnected", session.error);
      return;
    }

    // Anything else is a transient drop: back off and rebuild the socket.
    session.status = "connecting";
    session.retries += 1;
    const delay = Math.min(30_000, 1_000 * 2 ** Math.min(session.retries, 5));
    await this.flushCredentials(session);
    await this.emit(session, "reconnect", `Connection lost (${reasonName(statusCode)}). Reconnecting.`);
    this.scheduleReconnect(session, { delay });
  }

  async handleQr(session, qr) {
    session.registered = Boolean(session.sock?.authState?.creds?.registered);

    if (session.method === "pair") {
      await this.requestCode(session);
      return;
    }

    session.qr = qr;
    session.qrExpiresAt = new Date(Date.now() + config.qrTtlSeconds * 1000).toISOString();
    session.qrImage = await QRCode.toDataURL(qr, { margin: 1, width: 320, errorCorrectionLevel: "M" }).catch(() => null);
    session.status = "pending";
    session.error = null;
    session.updatedAt = new Date().toISOString();

    if (!session.qrAnnounced) {
      session.qrAnnounced = true;
      await this.emit(session, "pending", "QR code ready to scan");
    }
  }

  // Baileys only accepts a pairing request once WhatsApp has completed the
  // handshake and emitted a qr. One request per socket, retried on the next qr
  // when WhatsApp rejects it.
  async requestCode(session) {
    if (session.closing) return null;
    if (session.method !== "pair") return null;
    if (!session.phone) return null;
    if (session.sock?.authState?.creds?.registered) return null;
    if (session.codeRequested) return session.pairingCode;

    session.codeRequested = true;

    try {
      const code = await session.sock.requestPairingCode(session.phone);
      if (!code || typeof code !== "string") {
        throw new Error("WhatsApp returned an empty pairing code");
      }
      session.pairingCode = code;
      session.pairingCodeExpiresAt = new Date(Date.now() + config.pairingTtlMinutes * 60_000).toISOString();
      session.codeFailures = 0;
      session.status = "pending";
      session.error = null;
      await this.emit(session, "pending", `Pairing code generated for ${mask(session.phone)}`);
      return code;
    } catch (error) {
      session.codeRequested = false;
      const info = describeError(error);
      session.codeFailures = (session.codeFailures || 0) + 1;
      console.error(
        `[session ${session.ref}] pairing code request failed ${JSON.stringify(info)} state=${JSON.stringify({
          status: session.status,
          socket_open: Boolean(session.sock?.ws?.isOpen),
          registered: session.registered,
          attempt: session.codeFailures,
        })}`
      );
      session.error = pairErrorFor(info);
      if (session.codeFailures >= 3) session.status = "error";
      await this.emit(session, "error", session.error);
      return null;
    }
  }

  async flushCredentials(session) {
    try {
      await session.credentialWrites;
    } catch {
      /* already reported by the write handler */
    }
  }

  scheduleReconnect(session, { delay }) {
    if (session.closing) return;
    if (session.reconnectTimer) return;

    session.reconnectTimer = setTimeout(async () => {
      session.reconnectTimer = null;
      if (session.closing || this.sessions.get(session.ref) !== session) return;
      await this.flushCredentials(session);
      session.codeFailures = 0;
      try {
        await this.connect(session);
      } catch (error) {
        session.status = "error";
        session.error = "Could not reconnect the WhatsApp session.";
        console.error(`[session ${session.ref}] reconnect failed:`, describeError(error).message);
      }
    }, delay);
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
    session.qr = null;
    session.qrImage = null;
    session.qrExpiresAt = null;
  }

  // A fresh QR means a fresh socket: WhatsApp invalidates the old payload as
  // soon as the socket it belongs to goes away.
  async refreshQr(ref) {
    const session = this.sessions.get(ref);
    if (!session) return { error: "NOT_FOUND" };
    if (session.status === "connected") {
      return { error: "ALREADY_CONNECTED", message: "This session is already connected." };
    }

    await this.closeSession(session);
    session.closing = false;
    session.status = "pending";
    session.error = null;
    session.codeRequested = false;
    session.qrAnnounced = false;
    await this.connect(session);
    return { ok: true };
  }

  async reconnect(ref) {
    const session = this.sessions.get(ref);
    if (!session) return { error: "NOT_FOUND" };
    await this.closeSession(session);
    session.closing = false;
    session.status = "connecting";
    session.codeFailures = 0;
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
    // Credentials of a linked device must survive a cancelled attempt.
    const registered = Boolean(session.sock?.authState?.creds?.registered) || session.registered;
    await this.closeSession(session, { removeCredentials: !registered });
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
        const session = this.newSession({ userId, ref, phone: null, method: "qr" });
        this.sessions.set(ref, session);
        try {
          await this.connect(session);
          restored += 1;
        } catch (error) {
          console.error(`[restore ${ref}] failed:`, describeError(error).message);
        }
      }
    }
    return restored;
  }

  liveCount() {
    return [...this.sessions.values()].filter((session) => session.status === "connected").length;
  }
}

function lastDisconnectCode(update) {
  return update?.lastDisconnect?.error?.output?.statusCode;
}