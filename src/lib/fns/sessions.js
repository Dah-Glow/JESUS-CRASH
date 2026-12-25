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
    const db = context.getBase44();
    const svc = db.asServiceRole;
    const user = context.user;

    const digits = cleanPhone(data.phone_number);
    if (!PHONE_RE.test(digits)) {
      return { ok: false, code: "INVALID_PHONE", message: "Enter a valid WhatsApp number with 7 to 15 digits." };
    }

    const profileRows = await db.entities.UserProfile.filter({ created_by_id: user.id });
    if (profileRows[0]?.suspended) {
      return { ok: false, code: "SUSPENDED", message: "Your account is suspended. Contact support." };
    }

    const e164 = normalizeE164(data.phone_number, data.country_code);
    if (!/^[0-9]{8,15}$/.test(e164)) {
      return {
        ok: false,
        code: "INVALID_PHONE",
        message: "Enter the number in full international format, with the country code selected.",
      };
    }

    const result = await backend.requestPairing({
      user_id: user.id,
      phone_number: e164,
      country_code: data.country_code,
    });

    if (!result.ok) {
      const existing = await svc.entities.WhatsappSession.filter({ user_id: user.id, phone_number: e164 });
      if (existing[0]) {
        await svc.entities.WhatsappSession.update(existing[0].id, {
          status: "error",
          error_message: result.message,
        });
      }
      return { ok: false, code: result.code, message: result.message };
    }

    const payload = result.data || {};
    const sessionRef = payload.session_ref || payload.session_id;
    const ttlMinutes = (await getSettingsMap(svc)).pairing_code_ttl_minutes;
    const expiresAt = payload.expires_at || new Date(Date.now() + ttlMinutes * 60_000).toISOString();

    const existing = await svc.entities.WhatsappSession.filter({ user_id: user.id, phone_number: e164 });
    const body = {
      user_id: user.id,
      phone_number: e164,
      country: data.country,
      country_code: data.country_code,
      status: "pending",
      pairing_code: payload.pairing_code || null,
      pairing_code_expires_at: expiresAt,
      session_ref: sessionRef,
      error_message: null,
    };

    const session = existing[0]
      ? await svc.entities.WhatsappSession.update(existing[0].id, body)
      : await svc.entities.WhatsappSession.create({ ...body, reward_awarded: false });

    await svc.entities.SessionEvent.create({
      user_id: user.id,
      session_id: session.id,
      phone_number: e164,
      event_type: "code_generated",
      message: "Pairing code generated by the WhatsApp backend",
      source: "backend",
    });
    await notify(svc, {
      userId: user.id,
      title: "Pairing code ready",
      body: `Enter the code in WhatsApp for ${e164} before it expires.`,
      type: "pairing",
      severity: "info",
      link: "/connect",
    });

    return {
      ok: true,
      session,
      pairing_code: payload.pairing_code || null,
      expires_at: expiresAt,
    };
  });

export const refreshSessionStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ session_id: z.string() }))
  .handler(async ({ data, context }) => {
    const svc = context.getBase44().asServiceRole;
    const user = context.user;
    const session = await ownedSession(svc, user, data.session_id);

    if (!session.session_ref) {
      return { ok: true, status: session.status, session };
    }

    const result = await backend.status(session.session_ref);
    if (!result.ok) {
      return { ok: false, code: result.code, message: result.message, session };
    }

    const live = result.data || {};
    const status = ["connected", "connecting", "pending", "disconnected", "error"].includes(live.status)
      ? live.status
      : session.status;

    const patch = { status };
    if (live.device_name) patch.device_name = live.device_name;
    if (live.error) patch.error_message = live.error;
    if (status === "connected") {
      patch.last_connected_at = live.last_connected_at || new Date().toISOString();
      patch.error_message = null;
      patch.pairing_code = null;
    }

    let updated = await svc.entities.WhatsappSession.update(session.id, patch);

    // Session reward: granted once per session row, guarded by the reward claim reference.
    let reward = null;
    if (status === "connected" && !session.reward_awarded) {
      const settings = await getSettingsMap(svc);
      const granted = await awardCoinsOnce(svc, {
        userId: user.id,
        type: "session_reward",
        amount: settings.session_reward,
        reference: `session:${session.id}`,
        description: `WhatsApp session connected — ${session.phone_number}`,
      });
      updated = await svc.entities.WhatsappSession.update(session.id, { reward_awarded: true });
      reward = { awarded: granted.awarded, amount: settings.session_reward, balance: granted.balance };

      if (granted.awarded) {
        await notify(svc, {
          userId: user.id,
          title: `+${settings.session_reward} coins`,
          body: `WhatsApp ${session.phone_number} is connected.`,
          type: "coins",
          severity: "success",
          link: "/wallet",
        });
      }
      await svc.entities.SessionEvent.create({
        user_id: user.id,
        session_id: session.id,
        phone_number: session.phone_number,
        event_type: "connected",
        message: "Session connected and verified by the backend",
        source: "backend",
      });
      await logActivity(svc, {
        userId: user.id,
        action: "session.connected",
        description: `WhatsApp session ${session.phone_number} connected`,
        category: "session",
      });
    }

    return { ok: true, status, session: updated, reward, device_name: live.device_name || session.device_name };
  });

export const cancelPairing = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ session_id: z.string() }))
  .handler(async ({ data, context }) => {
    const svc = context.getBase44().asServiceRole;
    const session = await ownedSession(svc, context.user, data.session_id);

    if (session.session_ref) await backend.cancel(session.session_ref);

    const updated = await svc.entities.WhatsappSession.update(session.id, {
      status: "disconnected",
      pairing_code: null,
      pairing_code_expires_at: null,
    });
    await svc.entities.SessionEvent.create({
      user_id: context.user.id,
      session_id: session.id,
      phone_number: session.phone_number,
      event_type: "cancelled",
      message: "Pairing cancelled",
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

    if (session.session_ref) await backend.disconnect(session.session_ref);

    const updated = await svc.entities.WhatsappSession.update(session.id, {
      status: "disconnected",
      last_disconnected_at: new Date().toISOString(),
      pairing_code: null,
      session_ref: null,
    });
    await svc.entities.SessionEvent.create({
      user_id: user.id,
      session_id: session.id,
      phone_number: session.phone_number,
      event_type: "disconnected",
      message: "Session disconnected and credentials revoked",
      source: "user",
    });
    await notify(svc, {
      userId: user.id,
      title: "WhatsApp disconnected",
      body: `${session.phone_number} is no longer linked.`,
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
        message: "This session was logged out. Generate a new pairing code to link the number again.",
      };
    }

    const result = await backend.reconnect(session.session_ref);
    if (!result.ok) return { ok: false, code: result.code, message: result.message };

    await svc.entities.WhatsappSession.update(session.id, { status: "connecting", error_message: null });
    await svc.entities.SessionEvent.create({
      user_id: user.id,
      session_id: session.id,
      phone_number: session.phone_number,
      event_type: "reconnect",
      message: "Reconnect requested",
      source: "user",
    });
    return { ok: true };
  });