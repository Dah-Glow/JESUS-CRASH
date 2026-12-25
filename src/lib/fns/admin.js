import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { backendFetch } from "@/lib/fns/backend.server";
import { addCoins, asArray, getPublishedMenu, logActivity, notify } from "@/lib/fns/core.server";

const svc = (base44) => base44.asServiceRole;

function requireAdmin(user) {
  if (user.role !== "admin") throw Object.assign(new Error("Administrator access required."), { status: 403 });
}

export const adminOverview = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);

    const users = await db.entities.Profile.count({});
    const sessions = await db.entities.WhatsAppSession.count({});
    const connected = await db.entities.WhatsAppSession.count({ status: "connected" });
    const executions = await db.entities.CommandExecution.count({});
    const failed = await db.entities.CommandExecution.count({ status: "failed" });
    const commands = await db.entities.Command.count({ enabled: true });
    const wallets = asArray(await db.entities.CoinWallet.list({ limit: 200 }));
    const logs = asArray(await db.entities.ActivityLog.list({ sort: "-created_date", limit: 8 }));
    const health = await backendFetch("/health");
    const stats = await backendFetch("/api/stats");

    return {
      users,
      sessions,
      connected,
      executions,
      failed,
      commands,
      coins: wallets.reduce((sum, w) => sum + (w.balance || 0), 0),
      logs,
      backend: {
        configured: health.configured,
        online: health.ok,
        latency: health.latency || 0,
        uptimeSeconds: health.data?.uptimeSeconds ?? stats.data?.uptimeSeconds ?? null,
        sessions: stats.data?.sessions ?? null,
        errors: stats.data?.errors ?? 0,
        reconnects: stats.data?.reconnects ?? 0,
        version: health.data?.version || null,
      },
    };
  });

export const adminUsers = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);
    const users = asArray(await db.entities.User.list({ limit: 200 }));
    const profiles = asArray(await db.entities.Profile.list({ limit: 200 }));
    const wallets = asArray(await db.entities.CoinWallet.list({ limit: 200 }));
    const sessions = asArray(await db.entities.WhatsAppSession.list({ limit: 500 }));

    const rows = users.map((u) => {
      const profile = profiles.find((p) => p.user_id === u.id);
      const wallet = wallets.find((w) => w.user_id === u.id);
      const mine = sessions.filter((s) => s.created_by_id === u.id);
      return {
        id: u.id,
        email: u.email,
        full_name: u.full_name,
        role: u.role,
        joined: u.created_date,
        status: profile?.status || "active",
        balance: wallet?.balance || 0,
        sessions: mine.length,
        connected: mine.filter((s) => s.status === "connected").length,
      };
    });
    return { users: rows };
  });

export const adminUpdateUser = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      userId: z.string(),
      status: z.enum(["active", "suspended"]).optional(),
      role: z.enum(["admin", "user"]).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    if (data.userId === user.id && data.role === "user") {
      throw Object.assign(new Error("You cannot remove your own admin access."), { status: 400 });
    }
    const base44 = getBase44();
    const db = svc(base44);

    if (data.status) {
      const profiles = asArray(await db.entities.Profile.filter({ user_id: data.userId }, { limit: 1 }));
      if (profiles[0]) await db.entities.Profile.update(profiles[0].id, { status: data.status });
      await notify(base44, { id: data.userId }, {
        title: data.status === "suspended" ? "Account suspended" : "Account reactivated",
        message:
          data.status === "suspended"
            ? "An administrator suspended your account. Contact support for details."
            : "Your account is active again.",
        type: "security",
      });
    }
    if (data.role) {
      await db.entities.User.update(data.userId, { role: data.role });
    }
    await logActivity(base44, user, {
      action: "admin.user_update",
      target: data.userId,
      details: [data.status && `status=${data.status}`, data.role && `role=${data.role}`].filter(Boolean).join(", "),
      level: "warning",
    });
    return { ok: true };
  });

export const adminSessions = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);
    const sessions = asArray(await db.entities.WhatsAppSession.list({ sort: "-created_date", limit: 200 }));
    const users = asArray(await db.entities.User.list({ limit: 200 }));
    const enriched = sessions.map((s) => ({
      ...s,
      owner_email: users.find((u) => u.id === s.created_by_id)?.email || "unknown",
    }));
    return { sessions: enriched };
  });

export const adminAdjustCoins = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      userId: z.string(),
      amount: z.number().int().min(-10000).max(10000),
      description: z.string().min(1).max(120),
    }),
  )
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const result = await addCoins(base44, { id: data.userId, email: "" }, {
      amount: data.amount,
      type: "admin_adjust",
      description: data.description,
      reference: `admin:${Date.now()}:${data.userId}`,
    });
    await notify(base44, { id: data.userId }, {
      title: data.amount > 0 ? `+${data.amount} coins added` : `${data.amount} coins adjusted`,
      message: data.description,
      type: "reward",
    });
    await logActivity(base44, user, {
      action: "admin.coin_adjust",
      target: data.userId,
      details: `${data.amount > 0 ? "+" : ""}${data.amount} — ${data.description}`,
      level: "warning",
    });
    return { wallet: result.wallet };
  });

export const adminLogs = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ level: z.string().optional() }).optional())
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);
    const query = data?.level && data.level !== "all" ? { level: data.level } : {};
    const logs = asArray(await db.entities.ActivityLog.filter(query, { sort: "-created_date", limit: 100 }));
    const events = asArray(await db.entities.SessionEvent.list({ sort: "-created_date", limit: 60 }));
    return { logs, events };
  });

export const adminSystem = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const health = await backendFetch("/health");
    const stats = await backendFetch("/api/stats");
    const logs = await backendFetch("/api/logs");
    const settings = asArray(await svc(base44).entities.SystemSetting.list({ limit: 50 }));
    return {
      health: {
        configured: health.configured,
        online: health.ok,
        latency: health.latency || 0,
        status: health.status,
        data: health.data || {},
        error: health.ok ? null : health.data?.error || null,
      },
      stats: stats.ok ? stats.data : null,
      logs: logs.ok ? logs.data?.logs || [] : [],
      settings,
    };
  });

export const adminSaveSetting = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({ key: z.string().min(1).max(60), value: z.string().max(500), description: z.string().max(200).optional() }),
  )
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);
    const existing = asArray(await db.entities.SystemSetting.filter({ key: data.key }, { limit: 1 }));
    const record = existing[0]
      ? await db.entities.SystemSetting.update(existing[0].id, { value: data.value })
      : await db.entities.SystemSetting.create({ ...data, created_by_id: user.id });
    await logActivity(base44, user, {
      action: "admin.setting_save",
      target: data.key,
      details: "Application setting updated",
      level: "warning",
    });
    return { setting: record };
  });

export const adminSaveCommand = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      name: z.string().min(1).max(30),
      description: z.string().min(1).max(200),
      category: z.enum(["general", "utility", "group", "media", "tools", "menu"]),
      usage: z.string().max(120).optional(),
      permission: z.enum(["everyone", "admin", "owner"]),
      enabled: z.boolean(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);
    const { id, ...fields } = data;
    const record = id
      ? await db.entities.Command.update(id, fields)
      : await db.entities.Command.create({ ...fields, execution_count: 0, created_by_id: user.id });
    await logActivity(base44, user, {
      action: id ? "admin.command_update" : "admin.command_create",
      target: data.name,
      details: "Command catalogue changed",
    });
    return { command: record };
  });

export const adminDeleteCommand = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    await svc(base44).entities.Command.delete(data.id);
    await logActivity(base44, user, {
      action: "admin.command_delete",
      target: data.id,
      details: "Command removed",
      level: "warning",
    });
    return { ok: true };
  });

export const adminRewards = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);
    const rewards = asArray(await db.entities.Reward.list({ sort: "amount", limit: 50 }));
    const claims = asArray(
      await db.entities.CoinTransaction.filter(
        { type: { $in: ["reward", "session_reward", "welcome"] } },
        { sort: "-created_date", limit: 50 },
      ),
    );
    return { rewards, claims };
  });

export const adminSaveReward = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      key: z.string().min(1).max(40),
      title: z.string().min(1).max(60),
      description: z.string().max(200).optional(),
      amount: z.number().int().min(1).max(10000),
      requirement: z.enum(["none", "first_session", "first_command", "three_sessions"]),
      active: z.boolean(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);
    const { id, ...fields } = data;
    const record = id
      ? await db.entities.Reward.update(id, fields)
      : await db.entities.Reward.create({ ...fields, created_by_id: user.id });
    return { reward: record };
  });

export const adminMenuWorkspace = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);
    const versions = asArray(await db.entities.MenuConfiguration.list({ sort: "-version", limit: 20 }));
    const published = await getPublishedMenu(base44);
    const commands = asArray(await db.entities.Command.list({ sort: "category", limit: 200 }));
    return { versions, published, draft: versions.find((v) => v.status === "draft") || null, commands };
  });

export const adminSaveMenu = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ config: z.object({}).passthrough() }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);
    const drafts = asArray(await db.entities.MenuConfiguration.filter({ status: "draft" }, { sort: "-version", limit: 1 }));
    let record;
    if (drafts[0]) {
      record = await db.entities.MenuConfiguration.update(drafts[0].id, { config: data.config });
    } else {
      const all = asArray(await db.entities.MenuConfiguration.list({ sort: "-version", limit: 1 }));
      const nextVersion = (all[0]?.version || 0) + 1;
      record = await db.entities.MenuConfiguration.create({
        version: nextVersion,
        status: "draft",
        config: data.config,
        created_by_id: user.id,
      });
    }
    return { draft: record };
  });

export const adminPublishMenu = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);
    const draft = await db.entities.MenuConfiguration.get(data.id);

    const previous = asArray(await db.entities.MenuConfiguration.filter({ status: "published" }, { limit: 20 }));
    await Promise.all(previous.map((p) => db.entities.MenuConfiguration.update(p.id, { status: "draft" })));
    const published = await db.entities.MenuConfiguration.update(data.id, {
      status: "published",
      published_at: new Date().toISOString(),
    });

    const commands = asArray(await db.entities.Command.filter({ enabled: true }, { limit: 200 }));
    const sync = await backendFetch("/api/config/sync", {
      method: "POST",
      body: { menu: { ...draft.config, version: draft.version }, commands },
    });

    await logActivity(base44, user, {
      action: "admin.menu_publish",
      target: `v${draft.version}`,
      details: sync.ok ? "Menu published and pushed to the WhatsApp backend" : "Menu published (backend sync unavailable)",
      level: "warning",
    });
    return { published, synced: sync.ok, syncError: sync.ok ? null : sync.data?.error || "Backend not reachable" };
  });

export const adminRestoreMenu = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);
    const source = await db.entities.MenuConfiguration.get(data.id);
    const drafts = asArray(await db.entities.MenuConfiguration.filter({ status: "draft" }, { limit: 5 }));
    const target = drafts[0];
    if (target) {
      await db.entities.MenuConfiguration.update(target.id, { config: source.config });
      return { draft: { ...target, config: source.config } };
    }
    const all = asArray(await db.entities.MenuConfiguration.list({ sort: "-version", limit: 1 }));
    const created = await db.entities.MenuConfiguration.create({
      version: (all[0]?.version || 0) + 1,
      status: "draft",
      config: source.config,
      created_by_id: user.id,
    });
    return { draft: created };
  });