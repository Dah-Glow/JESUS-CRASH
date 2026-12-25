import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { adjustCoins, getSettingsMap, logActivity, notify } from "@/lib/server/account.server";
import { cached, clearCache } from "@/lib/server/cache.server";

function requireAdmin(context) {
  if (context.user?.role !== "admin") {
    throw Object.assign(new Error("Administrator access required"), { status: 403 });
  }
}

export const adminOverview = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const svc = context.getBase44().asServiceRole;
    return cached(`admin:overview:${context.user.id}`, () => loadOverview(svc));
  });

async function loadOverview(svc) {
    const [users, profiles, wallets, sessions, settings, logs, executions] = await Promise.all([
      svc.entities.User.list(),
      svc.entities.UserProfile.list("-created_date", 300),
      svc.entities.CoinWallet.list("-created_date", 300),
      svc.entities.WhatsappSession.list("-created_date", 200),
      getSettingsMap(svc),
      svc.entities.ActivityLog.list("-created_date", 40),
      svc.entities.CommandExecution.count({}),
    ]);

    const walletByUser = new Map(wallets.map((wallet) => [wallet.user_id, wallet]));
    const profileByUser = new Map(profiles.map((profile) => [profile.created_by_id, profile]));

    const rows = users.map((user) => ({
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      created_date: user.created_date,
      username: profileByUser.get(user.id)?.username || null,
      suspended: Boolean(profileByUser.get(user.id)?.suspended),
      balance: walletByUser.get(user.id)?.balance || 0,
      sessions: sessions.filter((session) => session.user_id === user.id).length,
    }));

    return {
      users: rows,
      sessions,
      settings,
      logs,
      stats: {
        totalUsers: users.length,
        suspended: rows.filter((row) => row.suspended).length,
        connectedSessions: sessions.filter((session) => session.status === "connected").length,
        coinsInCirculation: wallets.reduce((sum, wallet) => sum + (wallet.balance || 0), 0),
        executions,
      },
    };
}

export const adminAdjustCoins = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      user_id: z.string(),
      amount: z.number().int().min(-100000).max(100000).refine((value) => value !== 0, "Amount cannot be zero"),
      note: z.string().trim().max(200).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    clearCache();
    const svc = context.getBase44().asServiceRole;

    const balance = await adjustCoins(svc, {
      userId: data.user_id,
      amount: data.amount,
      type: data.amount > 0 ? "admin_credit" : "admin_debit",
      description: data.note || (data.amount > 0 ? "Credited by administrator" : "Deducted by administrator"),
      issuedBy: context.user.email,
    });

    await notify(svc, {
      userId: data.user_id,
      title: data.amount > 0 ? "Coins added" : "Coins deducted",
      body: `${data.amount > 0 ? "+" : ""}${data.amount} coins by an administrator.${data.note ? ` ${data.note}` : ""}`,
      type: "coins",
      severity: data.amount > 0 ? "success" : "warning",
      link: "/wallet",
    });
    await logActivity(svc, {
      userId: data.user_id,
      action: "admin.coins",
      description: `${data.amount > 0 ? "+" : ""}${data.amount} coins by ${context.user.email}`,
      category: "admin",
      actor: context.user.email,
    });

    return { ok: true, balance };
  });

export const adminUpdateUser = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      user_id: z.string(),
      suspended: z.boolean().optional(),
      role: z.enum(["admin", "user"]).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    clearCache();
    if (data.user_id === context.user.id) {
      throw Object.assign(new Error("You can't change your own access."), { status: 400 });
    }
    const svc = context.getBase44().asServiceRole;

    if (data.role) await svc.entities.User.update(data.user_id, { role: data.role });
    if (typeof data.suspended === "boolean") {
      const profiles = await svc.entities.UserProfile.filter({ created_by_id: data.user_id });
      if (profiles[0]) await svc.entities.UserProfile.update(profiles[0].id, { suspended: data.suspended });
      await notify(svc, {
        userId: data.user_id,
        title: data.suspended ? "Account suspended" : "Account reactivated",
        body: data.suspended
          ? "Your account was suspended by an administrator."
          : "Your account was reactivated. Welcome back.",
        type: "account",
        severity: data.suspended ? "error" : "success",
      });
    }

    await logActivity(svc, {
      userId: data.user_id,
      action: "admin.user_update",
      description: `Updated by ${context.user.email}`,
      category: "admin",
      actor: context.user.email,
    });
    return { ok: true };
  });

export const adminSaveSettings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      updates: z
        .array(
          z.object({
            key: z.string().min(1).max(60),
            value: z.string().max(400),
            value_type: z.enum(["number", "string", "boolean", "json"]),
            label: z.string().max(80).optional(),
            category: z.enum(["rewards", "platform", "backend"]).optional(),
          })
        )
        .min(1)
        .max(20),
    })
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    clearCache();
    const svc = context.getBase44().asServiceRole;

    for (const update of data.updates) {
      const existing = await svc.entities.SystemSetting.filter({ key: update.key });
      const payload = {
        key: update.key,
        value: String(update.value),
        value_type: update.value_type,
        label: update.label,
        category: update.category || "platform",
      };
      if (existing[0]) await svc.entities.SystemSetting.update(existing[0].id, payload);
      else await svc.entities.SystemSetting.create(payload);
    }

    await logActivity(svc, {
      userId: context.user.id,
      action: "admin.settings",
      description: `Platform settings updated (${data.updates.map((u) => u.key).join(", ")})`,
      category: "admin",
      actor: context.user.email,
    });
    return { ok: true };
  });

export const adminListSessions = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const svc = context.getBase44().asServiceRole;
    const rows = await svc.entities.WhatsappSession.filter({}, { sort: "-created_date", limit: 100 });
    return rows.items;
  });

export const adminLogs = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const svc = context.getBase44().asServiceRole;
    const rows = await svc.entities.ActivityLog.filter({}, { sort: "-created_date", limit: 120 });
    return rows.items;
  });

export const adminPlugins = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const svc = context.getBase44().asServiceRole;
    const rows = await svc.entities.Plugin.list("-created_date", 100);
    return rows;
  });

export const adminSetPluginStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ plugin_id: z.string(), status: z.enum(["approved", "rejected", "pending_review"]) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    clearCache();
    const svc = context.getBase44().asServiceRole;
    const updated = await svc.entities.Plugin.update(data.plugin_id, {
      status: data.status,
      verified: data.status === "approved",
    });
    await logActivity(svc, {
      userId: context.user.id,
      action: "admin.plugin",
      description: `Plugin ${updated.name} marked ${data.status}`,
      category: "admin",
      actor: context.user.email,
    });
    return updated;
  });

export const adminSaveCommand = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      key: z.string().trim().min(1).max(32).regex(/^[a-z0-9_-]+$/),
      name: z.string().trim().min(1).max(40),
      category: z.enum(["general", "media", "utility", "fun", "admin"]),
      description: z.string().trim().max(200).optional(),
      usage: z.string().trim().max(120).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    clearCache();
    const svc = context.getBase44().asServiceRole;
    const { id, ...fields } = data;
    const saved = id
      ? await svc.entities.Command.update(id, fields)
      : await svc.entities.Command.create({ ...fields, is_global: true, safe: true });
    return saved;
  });