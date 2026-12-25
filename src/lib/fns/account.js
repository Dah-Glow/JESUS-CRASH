import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  awardCoinsOnce,
  ensureBotSettings,
  ensureMenuConfig,
  ensureProfile,
  ensureWallet,
  getSettingsMap,
  logActivity,
  notify,
  publicRewardConfig,
} from "@/lib/server/account.server";

// Called once per app shell mount. Idempotent: creates the profile, wallet,
// bot settings and menu config on first run, and grants the signup bonus once.
export const ensureAccount = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getBase44();
    const svc = db.asServiceRole;
    const user = context.user;

    const profile = await ensureProfile(db, user);
    await ensureWallet(svc, user.id);
    const settings = await getSettingsMap(svc);

    if (!profile.suspended) {
      const bonus = await awardCoinsOnce(svc, {
        userId: user.id,
        type: "signup_bonus",
        amount: settings.signup_bonus,
        reference: "signup",
        description: `Welcome bonus — ${settings.signup_bonus} coins`,
      });
      if (bonus.awarded) {
        await notify(svc, {
          userId: user.id,
          title: "Welcome to Jesus Crash V2",
          body: `You received ${settings.signup_bonus} coins to start. Connect WhatsApp to earn more.`,
          type: "coins",
          severity: "success",
          link: "/wallet",
        });
        await logActivity(svc, {
          userId: user.id,
          action: "account.created",
          description: "Account created with welcome bonus",
          category: "auth",
        });
      }
    }

    await ensureBotSettings(db, user.id);
    await ensureMenuConfig(db, user.id);

    const wallet = await ensureWallet(svc, user.id);
    const sessions = await svc.entities.WhatsappSession.filter({ user_id: user.id });
    const unread = await svc.entities.Notification.count({ user_id: user.id, read: false });

    return {
      profile,
      wallet,
      rewards: publicRewardConfig(settings),
      unread,
      sessions,
      isAdmin: user.role === "admin",
      suspended: Boolean(profile.suspended),
    };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      username: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/),
      display_name: z.string().trim().max(60).optional(),
      bio: z.string().trim().max(280).optional(),
      country: z.string().trim().max(60).optional(),
      timezone: z.string().trim().max(60).optional(),
      avatar_url: z.string().trim().max(600).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const db = context.getBase44();
    const user = context.user;
    const rows = await db.entities.UserProfile.filter({ created_by_id: user.id });
    const profile = rows[0];
    if (!profile) throw Object.assign(new Error("Profile not found"), { status: 404 });

    const taken = await db.asServiceRole.entities.UserProfile.filter({ username: data.username });
    if (taken.some((row) => row.id !== profile.id)) {
      throw Object.assign(new Error("That username is already taken."), { status: 409 });
    }

    const updated = await db.entities.UserProfile.update(profile.id, data);
    await logActivity(db.asServiceRole, {
      userId: user.id,
      action: "profile.updated",
      description: "Profile details updated",
      category: "auth",
    });
    return updated;
  });

export const getProfilePage = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getBase44();
    const svc = db.asServiceRole;
    const user = context.user;

    const profile = await ensureProfile(db, user);
    const wallet = await ensureWallet(svc, user.id);
    const sessions = await svc.entities.WhatsappSession.filter({ user_id: user.id });
    const referrals = await svc.entities.RewardClaim.filter({ user_id: user.id, reward_type: "referral_reward" });
    const referredCount = await svc.entities.UserProfile.filter({ referred_by: profile.referral_code || "__none__" });

    return {
      user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role, created_date: user.created_date },
      profile,
      wallet,
      sessions,
      referredCount: referredCount.length,
      referrals,
    };
  });

export const applyReferralCode = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ code: z.string().trim().min(4).max(20) }))
  .handler(async ({ data, context }) => {
    const svc = context.getBase44().asServiceRole;
    const user = context.user;
    const code = data.code.trim().toUpperCase();

    const mine = await svc.entities.UserProfile.filter({ created_by_id: user.id });
    const profile = mine[0];
    if (!profile) throw Object.assign(new Error("Profile not found"), { status: 404 });
    if (profile.referral_code === code) throw Object.assign(new Error("You can't use your own referral code."), { status: 400 });
    if (profile.referred_by) throw Object.assign(new Error("A referral code is already applied to your account."), { status: 409 });

    const owners = await svc.entities.UserProfile.filter({ referral_code: code });
    const referrer = owners[0];
    if (!referrer) throw Object.assign(new Error("That referral code doesn't exist."), { status: 404 });

    const settings = await getSettingsMap(svc);
    await svc.entities.UserProfile.update(profile.id, { referred_by: code });

    const result = await awardCoinsOnce(svc, {
      userId: referrer.created_by_id,
      type: "referral_reward",
      amount: settings.referral_reward,
      reference: `referral:${user.id}`,
      description: "Referral reward",
    });
    await notify(svc, {
      userId: referrer.created_by_id,
      title: "Referral reward",
      body: `Someone joined with your code. ${settings.referral_reward} coins added.`,
      type: "coins",
      severity: "success",
      link: "/wallet",
    });
    await logActivity(svc, {
      userId: user.id,
      action: "referral.applied",
      description: `Referral code ${code} applied`,
      category: "coins",
    });

    return { ok: true, awarded: result.awarded };
  });

export const listNotifications = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const svc = context.getBase44().asServiceRole;
    const rows = await svc.entities.Notification.filter(
      { user_id: context.user.id },
      { sort: "-created_date", limit: 60 }
    );
    return rows.items;
  });

export const markNotificationRead = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const svc = context.getBase44().asServiceRole;
    const rows = await svc.entities.Notification.filter({ id: data.id, user_id: context.user.id });
    if (!rows[0]) throw Object.assign(new Error("Notification not found"), { status: 404 });
    return svc.entities.Notification.update(data.id, { read: true });
  });

export const markAllNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const svc = context.getBase44().asServiceRole;
    await svc.entities.Notification.updateMany(
      { user_id: context.user.id, read: false },
      { $set: { read: true } }
    );
    return { ok: true };
  });

export const listActivityLogs = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const svc = context.getBase44().asServiceRole;
    const rows = await svc.entities.ActivityLog.filter(
      { user_id: context.user.id },
      { sort: "-created_date", limit: 80 }
    );
    return rows.items;
  });