import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { awardCoinsOnce, getSettingsMap, logActivity, notify } from "@/lib/server/account.server";
import { backend, backendConfig } from "@/lib/server/backend.server";

const PHONE_RE = /^[0-9]{7,15}$/;

function cleanPhone(value) {
  return String(value || "").replace(/[^0-9]/g, "");
}

// WhatsApp needs the full international number with no plus sign and no
// national trunk zero. A number typed with the country code already in it must
// not end up carrying the dial code twice.
function normalizeE164(local, dial) {
  const digits = cleanPhone(local);
  const code = cleanPhone(dial);
  if (!code) return digits.replace(/^0+/, "");
  if (digits.startsWith(code)) return digits;
  return `${code}${digits.replace(/^0+/, "")}`;
}

async function ownedSession(svc, user, sessionId) {
  const rows = await svc.entities.WhatsappSession.filter({ id: sessionId, user_id: user.id });
  if (!rows[0]) throw Object.assign(new Error("Session not found"), { status: 404 });
  return rows[0];
}

export const getSessionOverview = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const svc = context.getBase44().asServiceRole;
    const user = context.user;
    const { configured } = backendConfig();

    const sessions = await svc.entities.WhatsappSession.filter(
      { user_id: user.id },
      { sort: "-created_date", limit: 20 }
    );
    const events = await svc.entities.SessionEvent.filter(
      { user_id: user.id },
      { sort: "-created_date", limit: 30 }
    );
    const settings = await getSettingsMap(svc);

    return {
      sessions: sessions.items,
      events: events.items,
      backendConfigured: configured,
      sessionReward: settings.session_reward,
      pairingTtlMinutes: settings.pairing_code_ttl_minutes,
    };
  });

export const getBackendHealth = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async () => {
    const result = await backend.health();
    if (!result.ok) return { online: false, code: result.code, message: result.message };
    return { online: true, data: result.data };
  });

// Starts a connection job. The backend answers as soon as it has accepted the
// job, so this never waits for a QR scan or a pairing code.
async function beginConnection({ db, svc, user, method, phone_number, country, country_code }) {
  const profileRows = await db.entities.UserProfile.filter({ created_by_id: user.id });
  if (profileRows[0]?.suspended) {
    return { ok: false, code: "SUSPENDED", message: "Your account is suspended. Contact support." };
  }

  const existing = await svc.entities.WhatsappSession.filter({ user_id: user.id }, { sort: "-created_date", limit: 20 });
  const connected = existing.items.find((row) => row.status === "connected");
  if (connected) {
    return { ok: false, code: "ALREADY_CONNECTED", message: "This account already has a connected WhatsApp session." };
  }

  let e164 = null;
  if (method === "pair") {
    if (!PHONE_RE.test(cleanPhone(phone_number))) {
      return { ok: false, code: "INVALID_PHONE", message: "Enter a valid WhatsApp number with 7 to 15 digits." };
    }
    e164 = normalizeE164(phone_number, country_code);
    if (!/^[0-9]{8,15}$/.test(e164)) {
      return {
        ok: false,
        code: "INVALID_PHONE",
        message: "Enter the number in full international format, with the country code selected.",
      };
    }
  }

  const result = await backend.connect({
    user_id: user.id,
    method,
    phone_number: e164,
    country_code: country_code || null,
  });

  if (!result.ok) return { ok: false, code: result.code, message: result.message };

  const payload = result.data || {};
  const sessionRef = payload.session_ref;
  if (!sessionRef) {
    return { ok: false, code: "BAD_BACKEND_RESPONSE", message: "The WhatsApp backend did not return a session." };
  }

  const reusable = existing.items.find((row) =>
    method === "qr" ? row.auth_method === "qr" && row.status !== "connected" : row.phone_number === e164
  );

  const body = {
    user_id: user.id,
    auth_method: method,
    job_id: payload.job_id || null,
    session_ref: sessionRef,
    status: "pending",
    error_message: null,
    pairing_code: null,
    pairing_code_expires_at: null,
    country: country || reusable?.country || null,
    country_code: country_code || reusable?.country_code || null,
  };
  if (e164) body.phone_number = e164;

  const session = reusable
    ? await svc.entities.WhatsappSession.update(reusable.id, body)
    : await svc.entities.WhatsappSession.create({ ...body, reward_awarded: false });

  await svc.entities.SessionEvent.create({
    user_id: user.id,
    session_id: session.id,
    phone_number: e164 || null,
    event_type: "pairing_requested",
    message: method === "qr" ? "QR connection started" : "Pairing code requested",
    source: "user",
  });

  return { ok: true, session, method, job_id: payload.job_id || null };
}

export const startConnection = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      method: z.enum(["qr", "pair"]),
      phone_number: z.string().max(20).optional(),
      country: z.string().trim().max(60).optional(),
      country_code: z.string().trim().max(6).optional(),
    })
  )
  .handler(async ({ data, context }) =>
    beginConnection({
      db: context.getBase44(),
      svc: context.getBase44().asServiceRole,
      user: context.user,
      method: data.method,
      phone_number: data.phone_number,
      country: data.country,
      country_code: data.country_code,
    })
  );

// Backwards-compatible entry point used by the sessions list page.
export const requestPairing = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      phone_number: z.string().min(7).max(20),
      country: z.string().trim().max(60),
      country_code: z.string().trim().max(6),
    })
  )
  .handler(async ({ data, context }) => {
    const result = await beginConnection({
      db: context.getBase44(),
      svc: context.getBase44().asServiceRole,
      user: context.user,
      method: "pair",
      phone_number: data.phone_number,
      country: data.country,
      country_code: data.country_code,
    });
    if (!result.ok) return result;
    return { ...result, pairing_code: null, expires_at: null };
  });

// The polling endpoint: live job state, QR image and pairing code, with the
// database kept in step only when something actually changed.
export const refreshSessionStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ session_id: z.string() }))
  .handler(async ({ data, context }) => {
    const svc = context.getBase44().asServiceRole;
    const user = context.user;
    const session = await ownedSession(svc, user, data.session_id);

    if (!session.session_ref) {
      return { ok: true, status: session.status, session, qr_image: null, pairing_code: null };
    }

    const result = await backend.status(session.session_ref, user.id);

    if (!result.ok) {
      // The backend forgot this session (restart, cleanup, or a cancelled job).
      if (result.status === 404) {
        const updated = await svc.entities.WhatsappSession.update(session.id, {
          status: "error",
          error_message: "The WhatsApp connection was lost. Start a new connection.",
          session_ref: null,
        });
        return {
          ok: true,
          status: "error",
          session: updated,
          error: updated.error_message,
          qr_image: null,
          pairing_code: null,
        };
      }
      return { ok: false, code: result.code, message: result.message, session, qr_image: null, pairing_code: null };
    }

    const live = result.data || {};
    const status = ["connected", "connecting", "pending", "disconnected", "error"].includes(live.status)
      ? live.status
      : session.status;

    const patch = {};
    if (status !== session.status) patch.status = status;
    if (live.device_name && live.device_name !== session.device_name) patch.device_name = live.device_name;
    if (live.phone_number && live.phone_number !== session.phone_number) patch.phone_number = live.phone_number;
    if (live.pairing_code && live.pairing_code !== session.pairing_code) {
      patch.pairing_code = live.pairing_code;
      patch.pairing_code_expires_at = live.pairing_code_expires_at || null;
    }
    if (status === "connected") {
      patch.error_message = null;
      patch.pairing_code = null;
      patch.pairing_code_expires_at = null;
      patch.last_connected_at = live.last_connected_at || new Date().toISOString();
    } else if (live.error && live.error !== session.error_message) {
      patch.error_message = live.error;
    }

    let updated = session;
    if (Object.keys(patch).length) updated = await svc.entities.WhatsappSession.update(session.id, patch);

    // Session reward: granted once per session row, guarded by the reward claim reference.
    let reward = null;
    if (status === "connected" && !session.reward_awarded) {
      const settings = await getSettingsMap(svc);
      const granted = await awardCoinsOnce(svc, {
        userId: user.id,
        type: "session_reward",
        amount: settings.session_reward,
        reference: `session:${session.id}`,
        description: `WhatsApp session connected — ${updated.phone_number || "linked device"}`,
      });
      updated = await svc.entities.WhatsappSession.update(session.id, { reward_awarded: true });
      reward = { awarded: granted.awarded, amount: settings.session_reward, balance: granted.balance };

      if (granted.awarded) {
        await notify(svc, {
          userId: user.id,
          title: `+${settings.session_reward} coins`,
          body: `WhatsApp ${updated.phone_number || "device"} is connected.`,
          type: "coins",
          severity: "success",
          link: "/wallet",
        });
      }
      await svc.entities.SessionEvent.create({
        user_id: user.id,
        session_id: session.id,
        phone_number: updated.phone_number || null,
        event_type: "connected",
        message: "Session connected and verified by the backend",
        source: "backend",
      });
      await logActivity(svc, {
        userId: user.id,
        action: "session.connected",
        description: `WhatsApp session ${updated.phone_number || "device"} connected`,
        category: "session",
      });
    }

    return {
      ok: true,
      status,
      session: updated,
      reward,
      device_name: live.device_name || session.device_name || null,
      qr_image: live.qr_image || null,
      qr_expires_at: live.qr_expires_at || null,
      pairing_code: status === "connected" ? null : live.pairing_code || null,
      pairing_code_expires_at: status === "connected" ? null : live.pairing_code_expires_at || null,
      error: status === "connected" ? null : live.error || null,
      linked: Boolean(live.linked),
    };
  });

export const refreshQrCode = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ session_id: z.string() }))
  .handler(async ({ data, context }) => {
    const svc = context.getBase44().asServiceRole;
    const user = context.user;
    const session = await ownedSession(svc, user, data.session_id);

    if (!session.session_ref) {
      return { ok: false, code: "NO_SESSION", message: "Start a connection first." };
    }

    const result = await backend.refreshQr(session.session_ref, user.id);
    if (!result.ok) return { ok: false, code: result.code, message: result.message };

    await svc.entities.WhatsappSession.update(session.id, { status: "pending", error_message: null });
    return { ok: true };
  });

export const cancelPairing = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ session_id: z.string() }))
  .handler(async ({ data, context }) => {
    const svc = context.getBase44().asServiceRole;
    const user = context.user;
    const session = await ownedSession(svc, user, data.session_id);

    if (session.session_ref) await backend.cancel(session.session_ref, user.id);

    const updated = await svc.entities.WhatsappSession.update(session.id, {
      status: "disconnected",
      pairing_code: null,
      pairing_code_expires_at: null,
      session_ref: null,
      error_message: null,
    });
    await svc.entities.SessionEvent.create({
      user_id: user.id,
      session_id: session.id,
      phone_number: session.phone_number || null,
      event_type: "cancelled",
      message: "Connection attempt cancelled",
      source: "user",
    });
    return updated;
  });

export const disconnectSession = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ session_id: z.string() }))
  .handler(async ({ data, context }) => {
    const svc = context.getBase44().asServiceRole;
    const user = context.user;
    const session = await ownedSession(svc, user, data.session_id);

    if (session.session_ref) await backend.disconnect(session.session_ref, user.id);

    const updated = await svc.entities.WhatsappSession.update(session.id, {
      status: "disconnected",
      last_disconnected_at: new Date().toISOString(),
      pairing_code: null,
      session_ref: null,
    });
    await svc.entities.SessionEvent.create({
      user_id: user.id,
      session_id: session.id,
      phone_number: session.phone_number || null,
      event_type: "disconnected",
      message: "Session disconnected and credentials revoked",
      source: "user",
    });
    await notify(svc, {
      userId: user.id,
      title: "WhatsApp disconnected",
      body: `${session.phone_number || "Your device"} is no longer linked.`,
      type: "disconnection",
      severity: "warning",
      link: "/sessions",
    });
    return updated;
  });

export const reconnectSession = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ session_id: z.string() }))
  .handler(async ({ data, context }) => {
    const svc = context.getBase44().asServiceRole;
    const user = context.user;
    const session = await ownedSession(svc, user, data.session_id);

    if (!session.session_ref) {
      return {
        ok: false,
        code: "NEW_PAIRING_REQUIRED",
        message: "This session was logged out. Start a new connection to link the number again.",
      };
    }

    const result = await backend.reconnect(session.session_ref, user.id);
    if (!result.ok) return { ok: false, code: result.code, message: result.message };

    await svc.entities.WhatsappSession.update(session.id, { status: "connecting", error_message: null });
    await svc.entities.SessionEvent.create({
      user_id: user.id,
      session_id: session.id,
      phone_number: session.phone_number || null,
      event_type: "reconnect",
      message: "Reconnect requested",
      source: "user",
    });
    return { ok: true };
  });