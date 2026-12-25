import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { backendFetch } from "@/lib/fns/backend.server";
import {
  addCoins,
  asArray,
  ensureBotSettings,
  ensureProfile,
  ensureWallet,
  getPublishedMenu,
  logActivity,
} from "@/lib/fns/core.server";

const svc = (base44) => base44.asServiceRole;

export const getOverview = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const db = svc(base44);

    const wallet = await ensureWallet(base44, user);
    const profile = await ensureProfile(base44, user);
    const settings = await ensureBotSettings(base44, user);
    const health = await backendFetch("/health");

    const sessions = asArray(
      await db.entities.WhatsAppSession.filter({ created_by_id: user.id }, { sort: "-created_date", limit: 50 }),
    );
    const commandCount = await db.entities.Command.count({ enabled: true });
    const executionCount = await db.entities.CommandExecution.count({ user_id: user.id });
    const recentExecutions = asArray(
      await db.entities.CommandExecution.filter({ user_id: user.id }, { sort: "-created_date", limit: 6 }),
    );
    const activity = asArray(
      await db.entities.ActivityLog.filter({ user_id: user.id }, { sort: "-created_date", limit: 6 }),
    );
    const notifications = asArray(
      await db.entities.Notification.filter({ user_id: user.id }, { sort: "-created_date", limit: 5 }),
    );
    const unread = await db.entities.Notification.count({ user_id: user.id, read: false });

    return {
      wallet,
      profile,
      settings,
      sessions,
      stats: {
        coins: wallet.balance || 0,
        totalSessions: sessions.length,
        connectedSessions: sessions.filter((s) => s.status === "connected").length,
        commands: commandCount,
        executions: executionCount,
        uptimeSeconds: health.data?.uptimeSeconds ?? null,
      },
      backend: {
        configured: health.configured,
        online: health.ok,
        latency: health.latency || 0,
        version: health.data?.version || null,
      },
      recentExecutions,
      activity,
      notifications,
      unread,
    };
  });

export const getProfileData = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    return {
      profile: await ensureProfile(base44, user),
      user: { email: user.email, full_name: user.full_name, role: user.role },
    };
  });

export const saveProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      display_name: z.string().min(1).max(60),
      country: z.string().max(60).optional(),
      phone: z.string().max(30).optional(),
      bio: z.string().max(300).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const profile = await ensureProfile(base44, user);
    const updated = await svc(base44).entities.Profile.update(profile.id, data);
    await logActivity(base44, user, { action: "profile.update", target: "Profile", details: "Profile details updated" });
    return { profile: updated };
  });

export const getWalletData = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const db = svc(base44);
    const wallet = await ensureWallet(base44, user);
    const transactions = asArray(
      await db.entities.CoinTransaction.filter({ user_id: user.id }, { sort: "-created_date", limit: 50 }),
    );
    const rewards = asArray(await db.entities.Reward.filter({ active: true }, { sort: "amount", limit: 30 }));
    const claimed = asArray(
      await db.entities.CoinTransaction.filter(
        { user_id: user.id, type: { $in: ["reward", "session_reward"] } },
        { limit: 100 },
      ),
    );
    return { wallet, transactions, rewards, claimedKeys: claimed.map((c) => c.reference).filter(Boolean) };
  });

export const claimReward = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ rewardKey: z.string().min(1).max(60) }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const db = svc(base44);
    const rewards = asArray(await db.entities.Reward.filter({ key: data.rewardKey, active: true }, { limit: 1 }));
    const reward = rewards[0];
    if (!reward) throw Object.assign(new Error("This reward is not available."), { status: 404 });

    const reference = `reward:${reward.key}:${user.id}`;
    const existing = asArray(await db.entities.CoinTransaction.filter({ user_id: user.id, reference }, { limit: 1 }));
    if (existing.length) throw Object.assign(new Error("You have already claimed this reward."), { status: 409 });

    const requirement = reward.requirement || "none";
    if (requirement === "first_session") {
      const connected = await db.entities.WhatsAppSession.count({ created_by_id: user.id, status: "connected" });
      if (!connected) throw Object.assign(new Error("Connect a WhatsApp session first."), { status: 400 });
    }
    if (requirement === "first_command") {
      const runs = await db.entities.CommandExecution.count({ user_id: user.id });
      if (!runs) throw Object.assign(new Error("Run a command from a connected session first."), { status: 400 });
    }
    if (requirement === "three_sessions") {
      const total = await db.entities.WhatsAppSession.count({ created_by_id: user.id });
      if (total < 3) throw Object.assign(new Error("Link three sessions to unlock this reward."), { status: 400 });
    }

    const result = await addCoins(base44, user, {
      amount: reward.amount,
      type: "reward",
      description: reward.title,
      reference,
    });
    if (!result.awarded) throw Object.assign(new Error("You have already claimed this reward."), { status: 409 });
    await logActivity(base44, user, {
      action: "wallet.reward_claimed",
      target: reward.title,
      details: `+${reward.amount} coins`,
    });
    return { wallet: result.wallet };
  });

export const listCommands = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const db = svc(base44);
    const commands = asArray(await db.entities.Command.list({ sort: "category", limit: 200 }));
    const executions = asArray(
      await db.entities.CommandExecution.filter({ user_id: user.id }, { sort: "-created_date", limit: 40 }),
    );
    const counts = {};
    executions.forEach((e) => {
      counts[e.command] = (counts[e.command] || 0) + 1;
    });
    return { commands, executions, counts };
  });

export const listSessionEvents = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ sessionId: z.string().optional() }).optional())
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const query = data?.sessionId ? { session_id: data.sessionId, created_by_id: user.id } : { created_by_id: user.id };
    return {
      events: asArray(await svc(base44).entities.SessionEvent.filter(query, { sort: "-created_date", limit: 50 })),
    };
  });

export const getMenuWorkspace = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { getBase44 } = context;
    const base44 = getBase44();
    const db = svc(base44);
    const versions = asArray(await db.entities.MenuConfiguration.list({ sort: "-version", limit: 12 }));
    const published = await getPublishedMenu(base44);
    const commands = asArray(await db.entities.Command.list({ sort: "category", limit: 200 }));
    const draft = versions.find((v) => v.status === "draft") || null;
    return { versions, published, draft, commands };
  });

export const getBotSettings = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    return { settings: await ensureBotSettings(base44, user) };
  });

export const saveBotSettings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      bot_name: z.string().min(1).max(40),
      prefix: z.string().min(1).max(3),
      owner_name: z.string().max(60).optional(),
      description: z.string().max(300).optional(),
      welcome_message: z.string().max(500).optional(),
      goodbye_message: z.string().max(500).optional(),
      group_rules: z.string().max(1000).optional(),
      auto_reply_enabled: z.boolean(),
      auto_react_enabled: z.boolean(),
      notifications_enabled: z.boolean(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const settings = await ensureBotSettings(base44, user);
    const updated = await svc(base44).entities.BotSettings.update(settings.id, data);
    await logActivity(base44, user, { action: "settings.update", target: "Bot settings", details: "Bot settings saved" });
    return { settings: updated };
  });

export const listNotifications = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const db = svc(base44);
    const notifications = asArray(
      await db.entities.Notification.filter({ user_id: user.id }, { sort: "-created_date", limit: 60 }),
    );
    const unread = await db.entities.Notification.count({ user_id: user.id, read: false });
    return { notifications, unread };
  });

export const markNotificationRead = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string(), all: z.boolean().optional() }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const db = svc(base44);
    if (data.all) {
      await db.entities.Notification.updateMany({ user_id: user.id, read: false }, { $set: { read: true } });
      return { ok: true };
    }
    const notification = await db.entities.Notification.get(data.id).catch(() => null);
    if (!notification || (notification.user_id !== user.id && user.role !== "admin")) {
      throw Object.assign(new Error("Not found"), { status: 404 });
    }
    await db.entities.Notification.update(data.id, { read: true });
    return { ok: true };
  });

export const listActivity = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const db = svc(base44);
    const activity = asArray(await db.entities.ActivityLog.filter({ user_id: user.id }, { sort: "-created_date", limit: 60 }));
    const executions = asArray(
      await db.entities.CommandExecution.filter({ user_id: user.id }, { sort: "-created_date", limit: 40 }),
    );
    const events = asArray(
      await db.entities.SessionEvent.filter({ created_by_id: user.id }, { sort: "-created_date", limit: 40 }),
    );
    return { activity, executions, events };
  });