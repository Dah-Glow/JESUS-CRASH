import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { asArray, logActivity, notify } from "@/lib/fns/core.server";
import { getReferralSettings, saveReferralSettings, settleReferrals } from "@/lib/fns/referral.server";

const svc = (base44) => base44.asServiceRole;

function requireAdmin(user) {
  if (user.role !== "admin") throw Object.assign(new Error("Administrator access required."), { status: 403 });
}

export const adminReferralOverview = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(
    z.object({ status: z.string().optional(), q: z.string().max(80).optional() }).optional(),
  )
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);

    const settings = await getReferralSettings(base44);
    const status = data?.status && data.status !== "all" ? data.status : null;
    const search = (data?.q || "").trim();

    const query = {};
    if (status) query.status = status;
    if (search) query.$or = [{ referrer_email: { $regex: search } }, { referred_email: { $regex: search } }, { referrer_code: { $regex: search } }];

    const referrals = asArray(
      await db.entities.Referral.filter(query, { sort: "-created_date", limit: 200 }),
    );
    const transactions = asArray(
      await db.entities.CoinTransaction.filter({ type: "referral" }, { sort: "-created_date", limit: 100 }),
    );
    const allReferrals = asArray(await db.entities.Referral.list({ limit: 500 }));
    const codes = await db.entities.ReferralCode.count({});

    const perReferrer = {};
    allReferrals.forEach((r) => {
      perReferrer[r.referrer_user_id] = (perReferrer[r.referrer_user_id] || 0) + 1;
    });

    return {
      settings,
      referrals,
      transactions,
      codes,
      stats: {
        total: allReferrals.length,
        rewarded: allReferrals.filter((r) => r.status === "rewarded").length,
        pending: allReferrals.filter((r) => r.status === "pending").length,
        qualified: allReferrals.filter((r) => r.status === "qualified").length,
        rejected: allReferrals.filter((r) => r.status === "rejected").length,
        coinsIssued: transactions.reduce((sum, t) => sum + (Number(t.amount) || 0), 0),
        suspicious: allReferrals.filter(
          (r) => r.risk === "flagged" || (perReferrer[r.referrer_user_id] || 0) > 10,
        ).length,
      },
    };
  });

export const adminSaveReferralSettings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      enabled: z.boolean(),
      referrer_reward: z.number().int().min(0).max(100000),
      referred_bonus: z.number().int().min(0).max(100000),
      min_sessions: z.number().int().min(1).max(20),
      daily_limit: z.number().int().min(1).max(1000),
      manual_review: z.boolean(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const settings = await saveReferralSettings(base44, data);
    await logActivity(base44, user, {
      action: "admin.referral_settings",
      target: "Referral program",
      details: `${settings.enabled ? "enabled" : "disabled"} · ${settings.referrer_reward}/${settings.referred_bonus} coins`,
      level: "warning",
    });
    return { settings };
  });

export const adminReviewReferral = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string(),
      action: z.enum(["approve", "reject", "flag"]),
      note: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    requireAdmin(user);
    const base44 = getBase44();
    const db = svc(base44);

    const referral = await db.entities.Referral.get(data.id).catch(() => null);
    if (!referral) throw Object.assign(new Error("Referral not found."), { status: 404 });

    if (data.action === "reject") {
      await db.entities.Referral.update(referral.id, {
        status: "rejected",
        review_note: data.note || "Rejected by an administrator",
      });
      await notify(base44, { id: referral.referred_user_id }, {
        title: "Referral not approved",
        message: data.note || "Your referral reward was reviewed and not approved.",
        type: "system",
      });
    } else if (data.action === "flag") {
      await db.entities.Referral.update(referral.id, {
        risk: referral.risk === "flagged" ? "none" : "flagged",
        review_note: data.note || referral.review_note || "",
      });
    } else {
      if (referral.status !== "rewarded") {
        await db.entities.Referral.update(referral.id, {
          status: "qualified",
          qualified_at: referral.qualified_at || new Date().toISOString(),
          review_note: data.note || "Approved by an administrator",
        });
      }
      await settleReferrals(base44, { referrerUserId: referral.referrer_user_id, force: true });
    }

    await logActivity(base44, user, {
      action: `admin.referral_${data.action}`,
      target: referral.referrer_code || referral.id,
      details: `${referral.referrer_email || referral.referrer_user_id} → ${referral.referred_email || referral.referred_user_id}`,
      level: "warning",
    });

    return { ok: true };
  });