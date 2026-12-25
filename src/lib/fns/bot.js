import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { backendFetch } from "@/lib/fns/backend.server";

const svc = (base44) => base44.asServiceRole;

async function loadOwnedSession(base44, user, sessionId) {
  const session = await svc(base44).entities.WhatsAppSession.get(sessionId).catch(() => null);
  if (!session) throw Object.assign(new Error("Session not found"), { status: 404 });
  if (session.created_by_id !== user.id && user.role !== "admin") {
    throw Object.assign(new Error("Forbidden"), { status: 403 });
  }
  return session;
}

// Reads the live automation/moderation state the command engine actually uses.
export const getBotState = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ sessionId: z.string() }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const session = await loadOwnedSession(getBase44(), user, data.sessionId);
    const res = await backendFetch(`/api/bot/${session.session_key}`);
    return {
      configured: res.configured,
      ok: res.ok,
      state: res.data?.state || null,
      error: res.ok ? null : res.data?.error || "The backend did not answer.",
    };
  });

export const saveBotState = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      sessionId: z.string(),
      automations: z.record(z.string(), z.boolean()).optional(),
      badwords: z.array(z.string().max(40)).max(200).optional(),
      sudo: z.array(z.string().max(40)).max(50).optional(),
      allowed: z.array(z.string().max(40)).max(200).optional(),
      clearWarnings: z.boolean().optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const session = await loadOwnedSession(getBase44(), user, data.sessionId);
    const { sessionId, ...body } = data;
    const res = await backendFetch(`/api/bot/${session.session_key}`, { method: "POST", body });
    return {
      ok: res.ok,
      state: res.data?.state || null,
      error: res.ok ? null : res.data?.error || "The backend did not save the settings.",
    };
  });