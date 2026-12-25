import { createFileRoute } from "@tanstack/react-router";
import { secrets } from "base44:runtime";

// Callback endpoint for the external Baileys service. It is the only way that
// service reads bot configuration and writes execution records, so it lives
// under /api/public-routes and proves itself with the shared backend key.
function authorized(request) {
  const expected = secrets.get("WHATSAPP_BACKEND_KEY") || "";
  const provided = request.headers.get("x-api-key") || "";
  if (!expected || provided.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i += 1) mismatch |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  return mismatch === 0;
}

export const Route = createFileRoute("/api/public-routes/whatsapp/sync")({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });

        const svc = context.getBase44().asServiceRole;
        const body = await request.json().catch(() => ({}));
        const action = String(body.action || "");
        const userId = String(body.user_id || "");
        if (!userId) return Response.json({ error: "user_id is required" }, { status: 400 });

        if (action === "config") {
          const [settingsRows, menuRows, customRows, catalog] = await Promise.all([
            svc.entities.BotSettings.filter({ user_id: userId }),
            svc.entities.MenuConfiguration.filter({ user_id: userId, status: "published" }),
            svc.entities.CustomCommand.filter({ user_id: userId, enabled: true }),
            svc.entities.Command.list("sort_order", 100),
          ]);

          return Response.json({
            ok: true,
            settings: settingsRows[0] || null,
            menu: menuRows[0] || null,
            custom_commands: customRows,
            catalog,
          });
        }

        if (action === "execution") {
          const commandName = String(body.command_name || "").slice(0, 64);
          if (!commandName) return Response.json({ error: "command_name is required" }, { status: 400 });

          let sessionId = body.session_id ? String(body.session_id) : null;
          if (body.session_ref) {
            const sessions = await svc.entities.WhatsappSession.filter({
              session_ref: String(body.session_ref),
              user_id: userId,
            });
            sessionId = sessions[0]?.id || null;
          }

          const record = await svc.entities.CommandExecution.create({
            user_id: userId,
            session_id: sessionId,
            command_name: commandName,
            status: body.status === "error" ? "error" : "success",
            error_message: body.error_message ? String(body.error_message).slice(0, 500) : null,
            duration_ms: Number(body.duration_ms) || 0,
            chat_type: ["private", "group"].includes(body.chat_type) ? body.chat_type : "unknown",
          });

          const custom = await svc.entities.CustomCommand.filter({ user_id: userId, name: commandName });
          if (custom[0]) {
            await svc.entities.CustomCommand.update(custom[0].id, { usage_count: (custom[0].usage_count || 0) + 1 });
          }
          return Response.json({ ok: true, id: record.id });
        }

        if (action === "event") {
          const eventType = String(body.event_type || "error");
          let session = null;
          if (body.session_ref) {
            const rows = await svc.entities.WhatsappSession.filter({
              session_ref: String(body.session_ref),
              user_id: userId,
            });
            session = rows[0] || null;
          } else if (body.session_id) {
            const rows = await svc.entities.WhatsappSession.filter({
              id: String(body.session_id),
              user_id: userId,
            });
            session = rows[0] || null;
          }

          if (session) {
            const patch = {};
            if (body.status) patch.status = body.status;
            if (body.status === "connected") {
              patch.last_connected_at = new Date().toISOString();
              patch.error_message = null;
            }
            if (body.status === "disconnected") patch.last_disconnected_at = new Date().toISOString();
            if (body.message && body.status === "error") patch.error_message = String(body.message).slice(0, 500);
            if (Object.keys(patch).length) await svc.entities.WhatsappSession.update(session.id, patch);
          }

          await svc.entities.SessionEvent.create({
            user_id: userId,
            session_id: session?.id || null,
            event_type: eventType,
            message: body.message ? String(body.message).slice(0, 400) : null,
            source: "backend",
          });
          return Response.json({ ok: true });
        }

        return Response.json({ error: "Unknown action" }, { status: 400 });
      },
    },
  },
});