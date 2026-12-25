import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { ensureMenuConfig, logActivity } from "@/lib/server/account.server";

const menuInput = z.object({
  title: z.string().trim().min(1).max(60),
  bot_name: z.string().trim().min(1).max(40),
  owner_name: z.string().trim().max(40).optional(),
  welcome_message: z.string().trim().max(400).optional(),
  description: z.string().trim().max(400).optional(),
  image_url: z.string().trim().max(600).optional().or(z.literal("")),
  footer: z.string().trim().max(160).optional(),
  accent_color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #a855f7"),
  layout: z.enum(["list", "compact", "boxed"]),
  categories: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        emoji: z.string().trim().max(8).optional(),
        commands: z
          .array(
            z.object({
              name: z.string().trim().min(1).max(32),
              description: z.string().trim().max(120).optional(),
            })
          )
          .max(40),
      })
    )
    .max(12),
});

export const getMenuConfig = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getBase44();
    const menu = await ensureMenuConfig(db, context.user.id);
    const catalog = await db.asServiceRole.entities.Command.list("sort_order", 100);
    return { menu, catalog };
  });

export const saveMenuConfig = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(menuInput)
  .handler(async ({ data, context }) => {
    const db = context.getBase44();
    const menu = await ensureMenuConfig(db, context.user.id);
    return db.entities.MenuConfiguration.update(menu.id, {
      ...data,
      image_url: data.image_url || null,
    });
  });

export const publishMenu = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(menuInput)
  .handler(async ({ data, context }) => {
    const db = context.getBase44();
    const user = context.user;
    const menu = await ensureMenuConfig(db, user.id);

    const saved = await db.entities.MenuConfiguration.update(menu.id, {
      ...data,
      image_url: data.image_url || null,
      status: "published",
      published_at: new Date().toISOString(),
      version: (menu.version || 1) + 1,
    });
    await logActivity(db.asServiceRole, {
      userId: user.id,
      action: "menu.published",
      description: `Menu "${data.title}" published (v${saved.version})`,
      category: "settings",
    });
    return saved;
  });

export const resetMenu = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getBase44();
    const menu = await ensureMenuConfig(db, context.user.id);
    await db.entities.MenuConfiguration.delete(menu.id);
    return ensureMenuConfig(db, context.user.id);
  });