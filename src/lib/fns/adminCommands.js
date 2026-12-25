import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { cached, clearCache } from "@/lib/server/cache.server";

function assertAdmin(user) {
  if (user?.role !== "admin") throw Object.assign(new Error("Administrators only"), { status: 403 });
}

export const adminCommandCenter = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    assertAdmin(context.user);
    const svc = context.getBase44().asServiceRole;
    return cached("admin:commands", () => loadCommandCenter(svc));
  });

async function loadCommandCenter(svc) {
  const [catalog, executions, errorCount, total] = await Promise.all([
    svc.entities.Command.list("sort_order", 200),
    svc.entities.CommandExecution.filter({}, { sort: "-created_date", limit: 60 }),
    svc.entities.CommandExecution.count({ status: "error" }),
    svc.entities.CommandExecution.count({}),
  ]);

  return {
    catalog,
    executions: executions.items,
    stats: { errorCount, total },
  };
}

export const adminSaveCommandEntry = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string(),
      name: z.string().trim().min(1).max(40),
      category: z.enum(["general", "media", "utility", "fun", "admin"]),
      description: z.string().trim().max(200).optional(),
      usage: z.string().trim().max(80).optional(),
      sort_order: z.number().int().min(0).max(999).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context.user);
    clearCache();
    const svc = context.getBase44().asServiceRole;
    const { id, ...fields } = data;
    return svc.entities.Command.update(id, fields);
  });