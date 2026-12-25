import { createFileRoute } from "@tanstack/react-router";
import { secrets } from "base44:runtime";
import { verifyCaller } from "@/lib/auth-middleware";

// Receives execution and connection reports from the persistent WhatsApp backend.
// Authenticated by the shared backend secret, so no user token is involved.
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i += 1) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

const verify = async ({ request }) => {
  const expected = secrets.get("WHATSAPP_BACKEND_SECRET");
  const provided = request.headers.get("x-knightflow-secret") || "";
  if (!expected || !safeEqual(provided, expected)) return null;
  return { service: "whatsapp-backend" };
};

export const Route = createFileRoute("/api/public-routes/backend-report")({
  server: {
    middleware: [verifyCaller(verify)],
    handlers: {
      POST: async ({ request, context }) => {
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") {
          return Response.json({ error: "Invalid payload" }, { status: 400 });
        }

        // Repository updates are platform-wide, not tied to one session: every
        // administrator gets the notice instead of a single session owner.
        if (body.type === "update_available") {
          const db = context.getBase44().asServiceRole;
          const files = Array.isArray(body.files) ? body.files.slice(0, 12).map((f) => String(f).slice(0, 120)) : [];
          const count = Number(body.count) || files.length;
          const listed = await db.entities.User.list({ limit: 100 }).catch(() => []);
          const admins = (Array.isArray(listed) ? listed : listed?.items || []).filter((u) => u.role === "admin");
          await Promise.all(
            admins.map((admin) =>
              db.entities.Notification.create({
                user_id: admin.id,
                title: "New bot commands available",
                message: `${count} command file(s) changed in the repository: ${files.join(", ")}`.slice(0, 400),
                type: "system",
                read: false,
                created_by_id: admin.id,
              }),
            ),
          );
          return Response.json({ ok: true, notified: admins.length });
        }

        const userId = typeof body.userId === "string" ? body.userId : "";
        if (!userId) return Response.json({ error: "userId required" }, { status: 400 });

        const db = context.getBase44().asServiceRole;

        try {
          if (body.type === "execution") {
            const command = String(body.command || "").slice(0, 40);
            if (!command) return Response.json({ error: "command required" }, { status: 400 });

            await db.entities.CommandExecution.create({
              user_id: userId,
              session_id: String(body.sessionKey || ""),
              session_name: String(body.sessionName || "").slice(0, 80),
              command,
              status: body.status === "failed" ? "failed" : "success",
              latency_ms: Number(body.latencyMs) || 0,
              output: String(body.output || "").slice(0, 400),
              chat_type: body.chatType === "group" ? "group" : "private",
              created_by_id: userId,
            });

            await db.entities.Command.updateMany({ name: command }, { $inc: { execution_count: 1 } });
            if (body.sessionKey) {
              await db.entities.WhatsAppSession.updateMany(
                { session_key: String(body.sessionKey) },
                { $inc: { execution_count: 1 } },
              );
            }
            return Response.json({ ok: true });
          }

          if (body.type === "connection") {
            const status = String(body.status || "info").slice(0, 40);
            const sessionKey = String(body.sessionKey || "").slice(0, 80);
            const now = new Date().toISOString();

            // The socket is the source of truth: mirror its state onto the user's
            // session record so the dashboard shows the real status even when the
            // browser was closed during pairing.
            const mirrorable = ["connected", "reconnecting", "disconnected", "failed"];
            if (sessionKey && mirrorable.includes(status)) {
              const patch = { status, last_seen_at: now };
              if (body.phoneMasked) patch.phone_masked = String(body.phoneMasked).slice(0, 40);
              if (status === "connected") {
                patch.connected_at = now;
                patch.health = "good";
                patch.last_error = "";
              } else if (status === "failed") {
                patch.health = "poor";
                patch.last_error = String(body.lastError || body.message || "Session failed.").slice(0, 300);
              } else {
                patch.health = "degraded";
                if (body.lastError) patch.last_error = String(body.lastError).slice(0, 300);
              }
              await db.entities.WhatsAppSession.updateMany({ session_key: sessionKey }, { $set: patch });
            }

            await db.entities.SessionEvent.create({
              session_id: String(body.sessionKey || ""),
              session_name: String(body.sessionName || "").slice(0, 80),
              type: "connection",
              message: String(body.message || `Session ${status}`).slice(0, 300),
              level: status === "failed" ? "error" : status === "reconnecting" ? "warning" : "info",
              created_by_id: userId,
            });

            if (status === "connected") {
              await db.entities.Notification.create({
                user_id: userId,
                title: "WhatsApp session connected",
                message: `${String(body.sessionName || "Your session")} is live.`,
                type: "connection",
                read: false,
                created_by_id: userId,
              });
            }
            return Response.json({ ok: true });
          }

          return Response.json({ error: "Unknown report type" }, { status: 400 });
        } catch (error) {
          return Response.json({ error: error?.message || "Report failed" }, { status: 500 });
        }
      },
    },
  },
});