import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { logActivity } from "@/lib/server/account.server";

export const listPlugins = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getBase44();
    const catalog = await db.asServiceRole.entities.Plugin.list("-created_date", 100);
    const installs = await db.entities.PluginInstall.filter({ created_by_id: context.user.id });
    return { catalog, installs };
  });

export const installPlugin = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ plugin_id: z.string() }))
  .handler(async ({ data, context }) => {
    const db = context.getBase44();
    const user = context.user;
    const svc = db.asServiceRole;

    const rows = await svc.entities.Plugin.filter({ id: data.plugin_id });
    const plugin = rows[0];
    if (!plugin) throw Object.assign(new Error("Plugin not found"), { status: 404 });
    if (plugin.status !== "approved") {
      throw Object.assign(new Error("This plugin is not approved for installation yet."), { status: 400 });
    }

    const existing = await db.entities.PluginInstall.filter({ created_by_id: user.id, plugin_id: plugin.id });
    if (existing[0]) return existing[0];

    const install = await db.entities.PluginInstall.create({
      user_id: user.id,
      plugin_id: plugin.id,
      plugin_slug: plugin.slug,
      plugin_name: plugin.name,
      enabled: true,
      installed_at: new Date().toISOString(),
    });

    await svc.entities.Plugin.update(plugin.id, { install_count: (plugin.install_count || 0) + 1 });
    await logActivity(svc, {
      userId: user.id,
      action: "plugin.installed",
      description: `${plugin.name} installed`,
      category: "settings",
    });
    return install;
  });

export const togglePluginInstall = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string(), enabled: z.boolean() }))
  .handler(async ({ data, context }) =>
    context.getBase44().entities.PluginInstall.update(data.id, { enabled: data.enabled })
  );

export const uninstallPlugin = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    await context.getBase44().entities.PluginInstall.delete(data.id);
    return { ok: true };
  });