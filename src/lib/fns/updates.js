import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { backendFetch, SLOW_TIMEOUT_MS } from "@/lib/fns/backend.server";

// Admin-only bridge to the persistent backend's GitHub update manager. The
// backend holds the shared secret; the browser never sees it.
function requireAdmin(user) {
  if (user.role !== "admin") throw Object.assign(new Error("Administrator access required."), { status: 403 });
}

const EMPTY = {
  settings: null,
  changes: [],
  counts: { added: 0, modified: 0, removed: 0, total: 0 },
  installed: [],
  history: [],
  checkedAt: null,
  repo: null,
  branch: null,
};

export const updatesOverview = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context.user);
    const res = await backendFetch("/api/updates", { timeoutMs: SLOW_TIMEOUT_MS });
    if (!res.ok) {
      return {
        ...EMPTY,
        configured: res.configured,
        ok: false,
        error: res.data?.error || "The WhatsApp backend did not answer.",
      };
    }
    return { configured: true, ok: true, error: null, ...EMPTY, ...res.data };
  });

export const updatesCheck = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context.user);
    const res = await backendFetch("/api/updates/check", { method: "POST", timeoutMs: SLOW_TIMEOUT_MS });
    return {
      ok: res.ok,
      error: res.ok ? null : res.data?.error || "The update check failed.",
      overview: res.data?.overview || null,
    };
  });

export const updatesInstall = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ file: z.string().min(1).max(160) }))
  .handler(async ({ context, data }) => {
    requireAdmin(context.user);
    const res = await backendFetch(`/api/updates/install/${encodeURIComponent(data.file)}`, {
      method: "POST",
      body: { approve: true },
      timeoutMs: SLOW_TIMEOUT_MS,
    });
    return {
      ok: res.ok,
      error: res.ok ? null : res.data?.error || "The update could not be installed.",
      activated: Boolean(res.data?.activated),
      overview: res.data?.overview || null,
    };
  });

export const updatesReject = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ file: z.string().min(1).max(160) }))
  .handler(async ({ context, data }) => {
    requireAdmin(context.user);
    const res = await backendFetch(`/api/updates/reject/${encodeURIComponent(data.file)}`, { method: "POST" });
    return { ok: res.ok, error: res.ok ? null : res.data?.error || "The update could not be rejected.", overview: res.data?.overview || null };
  });

export const updatesRollback = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ file: z.string().min(1).max(160) }))
  .handler(async ({ context, data }) => {
    requireAdmin(context.user);
    const res = await backendFetch(`/api/updates/rollback/${encodeURIComponent(data.file)}`, { method: "POST" });
    return { ok: res.ok, error: res.ok ? null : res.data?.error || "The rollback failed.", overview: res.data?.overview || null };
  });

export const updatesSaveSettings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      enabled: z.boolean(),
      intervalHours: z.number().min(1).max(168),
      notify: z.boolean().optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    requireAdmin(context.user);
    const res = await backendFetch("/api/updates/settings", { method: "POST", body: data });
    return { ok: res.ok, error: res.ok ? null : res.data?.error || "The settings could not be saved.", overview: res.data?.overview || null };
  });