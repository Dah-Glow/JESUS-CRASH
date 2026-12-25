import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  awardCoinsOnce,
  ensureProfile,
  ensureWallet,
  getSettingsMap,
  logActivity,
  notify,
  publicRewardConfig,
} from "@/lib/server/account.server";

function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export const getWalletPage = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getBase44();
    const svc = db.asServiceRole;
    const user = context.user;

    const wallet = await ensureWallet(svc, user.id);
    const settings = await getSettingsMap(svc);
    const profile = await ensureProfile(db, user);

    const transactions = await svc.entities.CoinTransaction.filter(
      { user_id: user.id },
      { sort: "-created_date", limit: 60 }
    );
    const claims = await svc.entities.RewardClaim.filter(
      { user_id: user.id },
      { sort: "-created_date", limit: 40 }
    );
    const referred = await svc.entities.UserProfile.filter({ referred_by: profile.referral_code || "__none__" });

    const lastDaily = claims.items.find((claim) => claim.reward_type === "daily_reward");
    const claimedToday = lastDaily?.reference === `daily:${dayKey()}`;

    return {
      wallet,
      rewards: publicRewardConfig(settings),
      transactions: transactions.items,
      claims: claims.items,
      claimedToday,
      referral: { code: profile.referral_code || null, referredCount: referred.length },
    };
  });

export const claimDailyReward = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}).optional())
  .handler(async ({ context }) => {
    const svc = context.getBase44().asServiceRole;
    const user = context.user;
    const settings = await getSettingsMap(svc);
    const key = dayKey();

    const result = await awardCoinsOnce(svc, {
      userId: user.id,
      type: "daily_reward",
      amount: settings.daily_reward,
      reference: `daily:${key}`,
      description: `Daily reward — ${key}`,
    });

    if (!result.awarded) {
      return { ok: false, message: "You already claimed today's reward. Come back tomorrow." };
    }

    const wallet = await ensureWallet(svc, user.id);
    await svc.entities.CoinWallet.update(wallet.id, { last_daily_claim_at: new Date().toISOString() });
    await notify(svc, {
      userId: user.id,
      title: `Daily reward claimed`,
      body: `+${settings.daily_reward} coins added to your wallet.`,
      type: "coins",
      severity: "success",
      link: "/wallet",
    });
    await logActivity(svc, {
      userId: user.id,
      action: "coins.daily",
      description: `Daily reward of ${settings.daily_reward} coins`,
      category: "coins",
    });

    return { ok: true, amount: settings.daily_reward, balance: result.balance };
  });