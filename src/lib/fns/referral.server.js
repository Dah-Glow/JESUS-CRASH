// Server-only referral engine. Every coin movement goes through the existing
// wallet helpers in core.server.js so there is exactly one balance system.
import { addCoins, asArray, logActivity, notify } from "@/lib/fns/core.server";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DAY_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_REFERRAL_SETTINGS = {
  enabled: true,
  referrer_reward: 100,
  referred_bonus: 50,
  min_sessions: 1,
  daily_limit: 20,
  manual_review: false,
};

const fail = (message, status) => Object.assign(new Error(message), { status });

function randomCode(length = 7) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export async function getReferralSettings(base44) {
  const db = base44.asServiceRole;
  const rows = asArray(await db.entities.ReferralSettings.list({ limit: 1 }));
  if (rows[0]) return rows[0];
  return db.entities.ReferralSettings.create({ ...DEFAULT_REFERRAL_SETTINGS });
}

export async function saveReferralSettings(base44, data) {
  const db = base44.asServiceRole;
  const rows = asArray(await db.entities.ReferralSettings.list({ limit: 1 }));
  const payload = {
    enabled: Boolean(data.enabled),
    referrer_reward: Number(data.referrer_reward) || 0,
    referred_bonus: Number(data.referred_bonus) || 0,
    min_sessions: Math.max(1, Number(data.min_sessions) || 1),
    daily_limit: Math.max(1, Number(data.daily_limit) || 1),
    manual_review: Boolean(data.manual_review),
  };
  if (rows[0]) return db.entities.ReferralSettings.update(rows[0].id, payload);
  return db.entities.ReferralSettings.create(payload);
}

export async function ensureReferralCode(base44, user) {
  const db = base44.asServiceRole;
  const existing = asArray(await db.entities.ReferralCode.filter({ user_id: user.id }, { limit: 1 }));
  if (existing[0]) return existing[0];

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = randomCode();
    const clash = asArray(await db.entities.ReferralCode.filter({ code }, { limit: 1 }));
    if (clash.length) continue;
    return db.entities.ReferralCode.create({ user_id: user.id, code, clicks: 0, created_by_id: user.id });
  }
  throw fail("Could not generate a referral code. Please try again.", 500);
}

// Records the relationship. Called with the *referred* user as the caller, but
// the row is owned by the referrer so only they can read it.
export async function createReferral(base44, user, rawCode) {
  const db = base44.asServiceRole;
  const code = String(rawCode || "").trim().toUpperCase();
  if (!code) throw fail("Enter a referral code.", 400);

  const settings = await getReferralSettings(base44);
  if (!settings.enabled) throw fail("The referral program is currently closed.", 400);

  const codes = asArray(await db.entities.ReferralCode.filter({ code }, { limit: 1 }));
  const owner = codes[0];
  if (!owner) throw fail("That referral code doesn't exist.", 404);
  if (owner.user_id === user.id) throw fail("You can't use your own referral code.", 400);

  const already = asArray(await db.entities.Referral.filter({ referred_user_id: user.id }, { limit: 1 }));
  if (already.length) throw fail("A referral is already recorded for this account.", 409);

  const since = new Date(Date.now() - DAY_MS).toISOString();
  const recent = asArray(
    await db.entities.Referral.filter(
      { referrer_user_id: owner.user_id, created_date: { $gte: since } },
      { limit: 200 },
    ),
  );
  const limit = Math.max(1, Number(settings.daily_limit) || 1);
  if (recent.length >= limit) {
    throw fail("This referral link reached its daily limit. Please try again tomorrow.", 429);
  }

  const referrer = await db.entities.User.get(owner.user_id).catch(() => null);

  const referral = await db.entities.Referral.create({
    referrer_user_id: owner.user_id,
    referrer_email: referrer?.email || "",
    referrer_code: code,
    referred_user_id: user.id,
    referred_email: user.email || "",
    status: "pending",
    referrer_reward: Number(settings.referrer_reward) || 0,
    referred_bonus: Number(settings.referred_bonus) || 0,
    risk: recent.length >= Math.ceil(limit / 2) ? "flagged" : "none",
    created_by_id: owner.user_id,
  });

  await db.entities.ReferralCode.update(owner.id, {
    clicks: Number(owner.clicks || 0) + 1,
    last_clicked_at: new Date().toISOString(),
  }).catch(() => null);

  await logActivity(base44, user, {
    action: "referral.joined",
    target: code,
    details: `Account created with referral code ${code}`,
  });

  if (referrer?.email) {
    await notify(base44, { id: owner.user_id }, {
      title: "New referral signup",
      message: `${user.email} joined with your referral code. Your reward unlocks once they connect WhatsApp.`,
      type: "reward",
    });
  }

  return referral;
}

// Promotes the caller's own pending referral once they meet the requirement.
export async function qualifyReferralFor(base44, user) {
  const db = base44.asServiceRole;
  const rows = asArray(await db.entities.Referral.filter({ referred_user_id: user.id, status: "pending" }, { limit: 1 }));
  const referral = rows[0];
  if (!referral) return null;

  const settings = await getReferralSettings(base44);
  const required = Math.max(1, Number(settings.min_sessions) || 1);
  const connected = await db.entities.WhatsAppSession.count({ created_by_id: user.id, status: "connected" });
  if (connected < required) return null;

  return db.entities.Referral.update(referral.id, {
    status: "qualified",
    qualified_at: new Date().toISOString(),
  });
}

// Pays qualified referrals through addCoins(), whose `reference` makes the
// credit idempotent — a second run can never pay the same referral twice.
export async function settleReferrals(base44, { referrerUserId, force = false } = {}) {
  const db = base44.asServiceRole;
  const settings = await getReferralSettings(base44);
  if (!force) {
    if (!settings.enabled) return { settled: 0 };
    if (settings.manual_review) return { settled: 0 };
  }

  const query = { status: "qualified" };
  if (referrerUserId) query.referrer_user_id = referrerUserId;
  const rows = asArray(await db.entities.Referral.filter(query, { sort: "created_date", limit: 50 }));

  let settled = 0;
  for (const row of rows) {
    const referral = await db.entities.Referral.get(row.id).catch(() => null);
    if (!referral || referral.status !== "qualified") continue;

    const referrer = { id: referral.referrer_user_id, email: referral.referrer_email || "" };
    const referred = { id: referral.referred_user_id, email: referral.referred_email || "" };

    if (Number(referral.referrer_reward) > 0) {
      await addCoins(base44, referrer, {
        amount: Number(referral.referrer_reward),
        type: "referral",
        description: `Referral reward — ${referral.referred_email || "new member"}`,
        reference: `referral:reward:${referral.id}`,
      });
    }
    if (Number(referral.referred_bonus) > 0) {
      await addCoins(base44, referred, {
        amount: Number(referral.referred_bonus),
        type: "referral",
        description: "Welcome bonus from a referral",
        reference: `referral:bonus:${referral.id}`,
      });
    }

    await db.entities.Referral.update(referral.id, {
      status: "rewarded",
      rewarded_at: new Date().toISOString(),
    });

    await notify(base44, referrer, {
      title: `+${Number(referral.referrer_reward) || 0} coins earned`,
      message: `Your referral ${referral.referred_email || "friend"} connected WhatsApp. The reward is in your wallet.`,
      type: "reward",
    });
    await notify(base44, referred, {
      title: "Referral welcome bonus",
      message: `You received ${Number(referral.referred_bonus) || 0} coins for joining with a referral code.`,
      type: "reward",
    });

    settled += 1;
  }
  return { settled };
}