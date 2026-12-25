import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { backendFetch } from "@/lib/fns/backend.server";

// Mega backup account settings. The password only travels from the admin form to
// the backend over the shared secret; the backend never returns it.
function requireAdmin(user) {
  if (user.role !== "admin") throw Object.assign(new Error("Administrator access required."), { status: 403 });
}

export const adminMegaStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context.user);
    const res = await backendFetch("/api/config/mega");
    if (!res.ok) {
      return {
        ok: false,
        configured: false,
        folder: "",
        email: "",
        source: "none",
        error: res.data?.error || "Mega settings are unavailable.",
      };
    }
    return { ok: true, ...res.data };
  });

export const adminSaveMega = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      email: z.string().regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, "Enter a valid email address.").max(200),
      password: z.string().max(200).optional(),
      folder: z.string().max(120).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    requireAdmin(context.user);
    const res = await backendFetch("/api/config/mega", {
      method: "POST",
      timeoutMs: 30000,
      body: { email: data.email, password: data.password || "", folder: data.folder || "" },
    });
    if (!res.ok) return { ok: false, error: res.data?.error || "Could not save the Mega account." };
    return { ok: true, mega: res.data.mega };
  });