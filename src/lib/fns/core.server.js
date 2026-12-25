// Shared server-side operations: wallet, notifications, activity, settings.
// Always called from a server function with an authenticated `user`.
export const WELCOME_COINS = 200;
export const SESSION_REWARD = 50;

const svc = (base44) => base44.asServiceRole;

// filter()/list() with an options object return a page ({ items }), not an array.
export const asArray = (result) => (Array.isArray(result) ? result : (result?.items ?? []));

export async function ensureWallet(base44, user) {
  const db = svc(base44);
  const existing = asArray(await db.entities.CoinWallet.filter({ user_id: user.id }, { limit: 1 }));
  if (existing.length) return existing[0];

  const wallet = await db.entities.CoinWallet.create({
    user_id: user.id,
    balance: WELCOME_COINS,
    total_earned: WELCOME_COINS,
    total_spent: 0,
    created_by_id: user.id,
  });
  await db.entities.CoinTransaction.create({
    user_id: user.id,
    amount: WELCOME_COINS,
    type: "welcome",
    description: "Welcome bonus",
    reference: `welcome:${user.id}`,
    balance_after: WELCOME_COINS,
    created_by_id: user.id,
  });
  return wallet;
}

export async function addCoins(base44, user, { amount, type, description, reference }) {
  const db = svc(base44);
  const wallet = await ensureWallet(base44, user);
  if (reference) {
    const dupe = asArray(await db.entities.CoinTransaction.filter({ user_id: user.id, reference }, { limit: 1 }));
    if (dupe.length) return { wallet, awarded: false };
  }
  const balance = Math.max(0, Number(wallet.balance || 0) + amount);
  const earned = amount > 0 ? Number(wallet.total_earned || 0) + amount : Number(wallet.total_earned || 0);
  const spent = amount < 0 ? Number(wallet.total_spent || 0) + Math.abs(amount) : Number(wallet.total_spent || 0);

  await db.entities.CoinWallet.update(wallet.id, { balance, total_earned: earned, total_spent: spent });
  await db.entities.CoinTransaction.create({
    user_id: user.id,
    amount,
    type,
    description,
    reference,
    balance_after: balance,
    created_by_id: user.id,
  });
  return { wallet: { ...wallet, balance }, awarded: true };
}

export async function notify(base44, user, { title, message, type = "system" }) {
  return svc(base44).entities.Notification.create({
    user_id: user.id,
    title,
    message,
    type,
    read: false,
    created_by_id: user.id,
  });
}

export async function logActivity(base44, user, { action, target, details, level = "info" }) {
  return svc(base44).entities.ActivityLog.create({
    user_id: user.id,
    actor_email: user.email || "",
    action,
    target,
    details,
    level,
    created_by_id: user.id,
  });
}

export async function ensureProfile(base44, user) {
  const db = svc(base44);
  const existing = asArray(await db.entities.Profile.filter({ user_id: user.id }, { limit: 1 }));
  if (existing.length) return existing[0];
  return db.entities.Profile.create({
    user_id: user.id,
    display_name: user.full_name || (user.email || "").split("@")[0],
    status: "active",
    created_by_id: user.id,
  });
}

export async function ensureBotSettings(base44, user) {
  const db = svc(base44);
  const existing = asArray(await db.entities.BotSettings.filter({ user_id: user.id }, { limit: 1 }));
  if (existing.length) return existing[0];
  return db.entities.BotSettings.create({
    user_id: user.id,
    bot_name: "JESUS-CRASH-V2 Bot",
    prefix: ".",
    owner_name: user.full_name || "Owner",
    description: "A WhatsApp assistant managed from JESUS-CRASH-V2.",
    welcome_message: "Welcome to the group! Type .menu to see what I can do.",
    goodbye_message: "Goodbye and good luck!",
    group_rules: "1. Be respectful.\n2. No spam or flooding.\n3. Keep on topic.",
    auto_reply_enabled: false,
    auto_react_enabled: false,
    notifications_enabled: true,
    created_by_id: user.id,
  });
}

export async function getPublishedMenu(base44) {
  const db = svc(base44);
  const published = asArray(await db.entities.MenuConfiguration.filter({ status: "published" }, { sort: "-version", limit: 1 }));
  return published[0] || null;
}