import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { asArray, ensureWallet } from "@/lib/fns/core.server";
import {
  createReferral,
  ensureReferralCode,
  getReferralSettings,
  qualifyReferralFor,
  settleReferrals,
} from "@/lib/fns/referral.server";

const svc = (base44) => base44.asServiceRole;

export const getReferralDashboard = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const db = svc(base44);

    const code = await ensureReferralCode(base44, user);
    await qualifyReferralFor(base44, user);
    await settleReferrals(base44, { referrerUserId: user.id });

    const settings = await getReferralSettings(base44);
    const wallet = await ensureWallet(base44, user);

    const referrals = asArray(
      await db.entities.Referral.filter({ referrer_user_id: user.id }, { sort: "-created_date", limit: 100 }),
    );
    const earned = asArray(
      await db.entities.CoinTransaction.filter({ user_id: user.id, type: "referral" }, { limit: 200 }),
    );
    const myReferral = asArray(
      await db.entities.Referral.filter({ referred_user_id: user.id }, { limit: 1 }),
    )[0] || null;

    return {
      code: code.code,
      clicks: Number(code.clicks || 0),
      settings,
      wallet,
      referrals,
      myReferral,
      stats: {
        total: referrals.length,
        successful: referrals.filter((r) => r.status === "rewarded").length,
        pending: referrals.filter((r) => r.status === "pending" || r.status === "qualified").length,
        rejected: referrals.filter((r) => r.status === "rejected").length,
        coins: earned.reduce((sum, t) => sum + (Number(t.amount) || 0), 0),
      },
    };
  });

export const applyReferral = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ code: z.string().min(3).max(20) }))
  .handler(async ({ context, data }) => {
    const { user, getBase44 } = context;
    const base44 = getBase44();
    const referral = await createReferral(base44, user, data.code);
    await qualifyReferralFor(base44, user);
    return { ok: true, status: referral.status };
  });