import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { SLOW_TIMEOUT_MS, backendConfig, backendFetch, maskPhone } from "@/lib/fns/backend.server";
import { SESSION_REWARD, addCoins, asArray, logActivity, notify } from "@/lib/fns/core.server";

const svc = (base44) => base44.asServiceRole;

async function loadOwnedSession(base44, user, sessionId) {
  const session = await svc(base44).entities.WhatsAppSession.get(sessionId).catch(() => null);
  if (!session) throw Object.assign(new Error("Session not found"), { status: 404 });
  if (session.created_by_id !== user.id && user.role !== "admin") {
    throw Object.assign(new Error("Forbidden"), { status: 403 });
  }
  return session;
}

export const listSessions = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const sessions = asArray(
      await svc(base44).entities.WhatsAppSession.filter(
        { created_by_id: user.id },
        { sort: "-created_date", limit: 50 },
      ),
    );
    return { sessions, backend: backendConfig() };
  });

export const startPairing = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      name: z.string().min(1).max(40),
      phone: z.string().min(6).max(24),
      country: z.string().max(6).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const digits = data.phone.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) {
      throw Object.assign(new Error("Enter a full international number, e.g. 15551234567."), { status: 400 });
    }

    const sessionKey = crypto.randomUUID();
    const record = await svc(base44).entities.WhatsAppSession.create({
      name: data.name,
      session_key: sessionKey,
      method: "pairing",
      phone_number: digits,
      phone_masked: maskPhone(digits),
      status: "waiting_pairing",
      health: "good",
      created_by_id: user.id,
    });

    const res = await backendFetch("/api/pair", {
      method: "POST",
      timeoutMs: SLOW_TIMEOUT_MS,
      body: { sessionKey, userId: user.id, phone: digits, name: data.name, country: data.country || null },
    });

    if (!res.ok) {
      await svc(base44).entities.WhatsAppSession.update(record.id, {
        status: res.configured ? "failed" : "disconnected",
        last_error: res.data?.error || "Pairing request failed.",
      });
      return {
        ok: false,
        sessionId: record.id,
        error: res.data?.error || "Pairing request failed.",
        configured: res.configured,
      };
    }

    await svc(base44).entities.SessionEvent.create({
      session_id: record.id,
      session_name: record.name,
      type: "pairing",
      message: "Pairing code requested for a new WhatsApp session.",
      level: "info",
      created_by_id: user.id,
    });
    await logActivity(base44, user, {
      action: "session.pairing_requested",
      target: record.name,
      details: `Pairing code requested for ${maskPhone(digits)}`,
    });

    return { ok: true, sessionId: record.id, code: res.data.code, expiresAt: res.data.expiresAt, configured: true };
  });

export const startQr = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ name: z.string().min(1).max(40) }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const sessionKey = crypto.randomUUID();
    const record = await svc(base44).entities.WhatsAppSession.create({
      name: data.name,
      session_key: sessionKey,
      method: "qr",
      status: "initializing",
      health: "good",
      created_by_id: user.id,
    });

    const res = await backendFetch("/api/qr", {
      method: "POST",
      timeoutMs: SLOW_TIMEOUT_MS,
      body: { sessionKey, userId: user.id, name: data.name },
    });

    if (!res.ok) {
      await svc(base44).entities.WhatsAppSession.update(record.id, {
        status: res.configured ? "failed" : "disconnected",
        last_error: res.data?.error || "QR request failed.",
      });
      return { ok: false, sessionId: record.id, error: res.data?.error || "QR request failed.", configured: res.configured };
    }

    await svc(base44).entities.WhatsAppSession.update(record.id, { status: "waiting_qr" });
    await logActivity(base44, user, { action: "session.qr_requested", target: record.name, details: "QR code requested" });
    return { ok: true, sessionId: record.id, qr: res.data.qr, expiresAt: res.data.expiresAt, configured: true };
  });

export const refreshSessionCode = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sessionId: z.string() }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const session = await loadOwnedSession(base44, user, data.sessionId);
    const res = await backendFetch(`/api/sessions/${session.session_key}/refresh`, {
      method: "POST",
      timeoutMs: SLOW_TIMEOUT_MS,
    });
    if (!res.ok) return { ok: false, error: res.data?.error || "Could not refresh the code." };
    return { ok: true, qr: res.data.qr, code: res.data.code, expiresAt: res.data.expiresAt };
  });

export const getSessionStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sessionId: z.string() }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const session = await loadOwnedSession(base44, user, data.sessionId);
    const res = await backendFetch(`/api/sessions/${session.session_key}/status`);
    // The backend may be unreachable for a moment; the stored record is still the
    // last known truth (the backend pushes transitions into it), so never drop it.
    const remote = res.ok ? res.data : null;
    const patch = {};
    if (!remote) {
      return {
        ok: false,
        session,
        error: res.data?.error || "Status unavailable.",
        configured: res.configured,
      };
    }

    if (remote.status && remote.status !== session.status) patch.status = remote.status;
    if (remote.phoneMasked && remote.phoneMasked !== session.phone_masked) patch.phone_masked = remote.phoneMasked;
    if (remote.connectedAt) patch.connected_at = remote.connectedAt;
    if (remote.lastError !== undefined) patch.last_error = remote.lastError || "";
    if (remote.lastSeenAt) patch.last_seen_at = remote.lastSeenAt;
    if (remote.health && remote.health !== session.health) patch.health = remote.health;

    let updated = session;
    if (Object.keys(patch).length) {
      updated = await svc(base44).entities.WhatsAppSession.update(session.id, patch);
    }

    // A verified first connection earns coins exactly once per account: the
    // reference makes the grant idempotent, so a status the backend pushed
    // before the first poll still pays out.
    if ((updated.status || session.status) === "connected") {
      const { awarded } = await addCoins(base44, user, {
        amount: SESSION_REWARD,
        type: "session_reward",
        description: "First WhatsApp session verified",
        reference: `session_reward:${user.id}`,
      });
      if (awarded) {
        await notify(base44, user, {
          title: "WhatsApp session connected",
          message: `${session.name} is now linked and responding.`,
          type: "connection",
        });
        await svc(base44).entities.SessionEvent.create({
          session_id: session.id,
          session_name: session.name,
          type: "connection",
          message: "Session connected successfully.",
          level: "info",
          created_by_id: user.id,
        });
      }
    }

    return {
      ok: true,
      session: updated,
      qr: remote.qr || null,
      code: remote.code || null,
      expiresAt: remote.expiresAt || null,
      configured: true,
    };
  });

export const reconnectSession = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sessionId: z.string() }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const session = await loadOwnedSession(base44, user, data.sessionId);
    const res = await backendFetch(`/api/sessions/${session.session_key}/reconnect`, { method: "POST" });
    if (!res.ok) return { ok: false, error: res.data?.error || "Reconnect failed." };
    await svc(base44).entities.WhatsAppSession.update(session.id, { status: "reconnecting", last_error: "" });
    await logActivity(base44, user, { action: "session.reconnect", target: session.name, details: "Reconnect requested" });
    return { ok: true };
  });

export const disconnectSession = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sessionId: z.string() }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const session = await loadOwnedSession(base44, user, data.sessionId);
    await backendFetch(`/api/sessions/${session.session_key}/disconnect`, { method: "POST" });
    await svc(base44).entities.WhatsAppSession.update(session.id, { status: "disconnected", health: "poor" });
    await svc(base44).entities.SessionEvent.create({
      session_id: session.id,
      session_name: session.name,
      type: "connection",
      message: "Session disconnected by the owner.",
      level: "warning",
      created_by_id: user.id,
    });
    await logActivity(base44, user, { action: "session.disconnect", target: session.name, details: "Session disconnected" });
    return { ok: true };
  });

export const deleteSession = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sessionId: z.string() }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const session = await loadOwnedSession(base44, user, data.sessionId);
    await backendFetch(`/api/sessions/${session.session_key}`, { method: "DELETE" });
    await svc(base44).entities.WhatsAppSession.delete(session.id);
    await logActivity(base44, user, { action: "session.delete", target: session.name, details: "Session deleted" });
    return { ok: true };
  });

export const backendStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async () => {
    const res = await backendFetch("/health");
    return {
      configured: res.configured,
      online: res.ok,
      latency: res.latency || 0,
      data: res.data,
      error: res.ok ? null : res.data?.error,
    };
  });