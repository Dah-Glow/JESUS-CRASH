import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { ensureBotSettings, logActivity } from "@/lib/server/account.server";
import { cached, clearCache } from "@/lib/server/cache.server";

const commandInput = z.object({
  name: z.string().trim().min(1).max(32).regex(/^[a-zA-Z0-9_-]+$/, "Use letters, numbers, dashes or underscores"),
  prefix: z.string().trim().min(1).max(3),
  description: z.string().trim().max(200).optional(),
  category: z.enum(["general", "media", "utility", "fun", "admin"]),
  trigger_type: z.enum(["exact", "contains", "starts_with"]),
  response_type: z.enum(["text", "image", "reaction"]),
  response_text: z.string().trim().max(1000).optional(),
  response_image_url: z.string().trim().max(600).optional(),
  reaction_emoji: z.string().trim().max(8).optional(),
  visibility: z.enum(["public", "private"]),
  enabled: z.boolean(),
});

export const listCommands = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getBase44();
    const svc = db.asServiceRole;
    const user = context.user;

    return cached(`commands:${user.id}`, () => loadCommands(db, svc, user));
  });

async function loadCommands(db, svc, user) {
    const settings = await ensureBotSettings(db, user.id);
    const catalog = await svc.entities.Command.list("sort_order", 100);
    const custom = await db.entities.CustomCommand.filter({ created_by_id: user.id });
    const executions = await svc.entities.CommandExecution.filter(
      { user_id: user.id },
      { sort: "-created_date", limit: 40 }
    );
    const errorCount = await svc.entities.CommandExecution.count({ user_id: user.id, status: "error" });
    const successCount = await svc.entities.CommandExecution.count({ user_id: user.id, status: "success" });

    return {
      catalog,
      custom,
      executions: executions.items,
      prefix: settings.prefix || ".",
      disabled: settings.disabled_commands || [],
      stats: { successCount, errorCount, total: successCount + errorCount },
    };
}

export const toggleCatalogCommand = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ key: z.string(), enabled: z.boolean() }))
  .handler(async ({ data, context }) => {
    const db = context.getBase44();
    clearCache();
    const settings = await ensureBotSettings(db, context.user.id);
    const current = new Set(settings.disabled_commands || []);
    if (data.enabled) current.delete(data.key);
    else current.add(data.key);

    return db.entities.BotSettings.update(settings.id, { disabled_commands: Array.from(current) });
  });

export const saveCustomCommand = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(commandInput.extend({ id: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const db = context.getBase44();
    const user = context.user;
    if (user.role !== "admin") {
      throw Object.assign(new Error("Only administrators can create commands."), { status: 403 });
    }
    const { id, ...fields } = data;
    clearCache();

    if (fields.response_type === "text" && !fields.response_text) {
      throw Object.assign(new Error("Add the text this command should reply with."), { status: 400 });
    }
    if (fields.response_type === "image" && !fields.response_image_url) {
      throw Object.assign(new Error("Add an image URL for this command."), { status: 400 });
    }
    if (fields.response_type === "reaction" && !fields.reaction_emoji) {
      throw Object.assign(new Error("Add the emoji to react with."), { status: 400 });
    }

    const existing = await db.entities.CustomCommand.filter({ created_by_id: user.id });
    const duplicate = existing.find(
      (row) => row.name.toLowerCase() === fields.name.toLowerCase() && row.id !== id
    );
    if (duplicate) {
      throw Object.assign(new Error(`You already have a command named ${fields.name}.`), { status: 409 });
    }

    const saved = id
      ? await db.entities.CustomCommand.update(id, fields)
      : await db.entities.CustomCommand.create({ ...fields, user_id: user.id, usage_count: 0 });

    await logActivity(db.asServiceRole, {
      userId: user.id,
      action: id ? "command.updated" : "command.created",
      description: `${fields.prefix}${fields.name} ${id ? "updated" : "created"}`,
      category: "command",
    });
    return saved;
  });

export const toggleCustomCommand = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string(), enabled: z.boolean() }))
  .handler(async ({ data, context }) => {
    clearCache();
    return context.getBase44().entities.CustomCommand.update(data.id, { enabled: data.enabled });
  });

export const deleteCustomCommand = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    clearCache();
    await context.getBase44().entities.CustomCommand.delete(data.id);
    return { ok: true };
  });