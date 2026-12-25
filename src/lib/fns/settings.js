import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { ensureBotSettings, logActivity } from "@/lib/server/account.server";

const settingsInput = z.object({
  bot_name: z.string().trim().min(1).max(40),
  bot_image_url: z.string().trim().max(600).optional().or(z.literal("")),
  owner_name: z.string().trim().max(40).optional(),
  prefix: z.string().trim().min(1).max(3),
  language: z.string().trim().min(2).max(10),
  mode: z.enum(["public", "private"]),
  auto_reactions: z.boolean(),
  reaction_emoji: z.string().trim().max(8).optional(),
  welcome_message: z.string().trim().max(500).optional(),
  goodbye_message: z.string().trim().max(500).optional(),
  rules: z.string().trim().max(1500).optional(),
  timezone: z.string().trim().max(60),
  notify_connections: z.boolean(),
  notify_coins: z.boolean(),
  notify_errors: z.boolean(),
});

export const getBotSettings = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getBase44();
    const settings = await ensureBotSettings(db, context.user.id);
    const sessions = await db.asServiceRole.entities.WhatsappSession.filter({ user_id: context.user.id });
    return { settings, sessions };
  });

export const saveBotSettings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(settingsInput.extend({ session_id: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const db = context.getBase44();
    const user = context.user;
    const { session_id, ...fields } = data;
    const settings = await ensureBotSettings(db, user.id);

    if (session_id) {
      const rows = await db.asServiceRole.entities.WhatsappSession.filter({ id: session_id, user_id: user.id });
      if (!rows[0]) throw Object.assign(new Error("Session not found"), { status: 404 });
    }

    const saved = await db.entities.BotSettings.update(settings.id, {
      ...fields,
      bot_image_url: fields.bot_image_url || null,
    });
    await logActivity(db.asServiceRole, {
      userId: user.id,
      action: "settings.saved",
      description: "Bot settings saved",
      category: "settings",
    });
    return saved;
  });