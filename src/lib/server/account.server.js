// Shared server-side account, ledger and audit helpers.
// Everything here runs with the service-role client, so every entry point must
// already have verified the caller (requireUser / admin check).

export const DEFAULT_SETTINGS = {
  signup_bonus: 200,
  session_reward: 50,
  daily_reward: 25,
  referral_reward: 100,
  platform_name: "Jesus Crash V2",
  maintenance_mode: "false",
  pairing_code_ttl_minutes: 20,
};

export async function getSetting(svc, key) {
  const rows = await svc.entities.SystemSetting.filter({ key });
  const row = rows[0];
  if (!row) return DEFAULT_SETTINGS[key] ?? null;
  if (row.value_type === "number") return Number(row.value);
  if (row.value_type === "boolean") return row.value === "true";
  return row.value;
}

export async function getSettingsMap(svc) {
  const rows = await svc.entities.SystemSetting.list("-created_date", 100);
  const map = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    map[row.key] = row.value_type === "number" ? Number(row.value) : row.value_type === "boolean" ? row.value === "true" : row.value;
  }
  return map;
}

export async function ensureWallet(svc, userId) {
  const rows = await svc.entities.CoinWallet.filter({ user_id: userId });
  if (rows[0]) return rows[0];
  return svc.entities.CoinWallet.create({
    user_id: userId,
    balance: 0,
    total_earned: 0,
    total_spent: 0,
    daily_streak: 0,
  });
}

export async function ensureProfile(db, user) {
  const rows = await db.entities.UserProfile.filter({ created_by_id: user.id });
  if (rows[0]) return rows[0];
  const base = (user.email || "user").split("@")[0].replace(/[^a-z0-9_]/gi, "").toLowerCase();
  const referralCode = `${base.slice(0, 6) || "jc"}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
  return db.entities.UserProfile.create({
    username: base || `user${user.id.slice(-4)}`,
    display_name: user.full_name || base || "Operator",
    referral_code: referralCode,
    timezone: "UTC",
  });
}

export async function ensureBotSettings(db, userId) {
  const rows = await db.entities.BotSettings.filter({ created_by_id: userId });
  if (rows[0]) return rows[0];
  return db.entities.BotSettings.create({
    user_id: userId,
    bot_name: "Jesus Crash V2",
    prefix: ".",
    language: "en",
    mode: "private",
    auto_reactions: true,
    reaction_emoji: "⚡",
    timezone: "UTC",
    disabled_commands: [],
  });
}

export async function ensureMenuConfig(db, userId) {
  const rows = await db.entities.MenuConfiguration.filter({ created_by_id: userId });
  if (rows[0]) return rows[0];
  return db.entities.MenuConfiguration.create({
    user_id: userId,
    title: "Jesus Crash V2",
    bot_name: "Jesus Crash V2",
    owner_name: "Operator",
    welcome_message: "Welcome! Here is everything I can do.",
    description: "Tap a command to run it.",
    footer: "Powered by Jesus Crash V2",
    accent_color: "#a855f7",
    layout: "list",
    status: "draft",
    version: 1,
    categories: [
      {
        name: "General",
        emoji: "⚡",
        commands: [
          { name: "menu", description: "Show this menu" },
          { name: "alive", description: "Check that the bot is online" },
          { name: "ping", description: "Measure response speed" },
          { name: "owner", description: "Contact the owner" },
          { name: "info", description: "Bot and session information" },
          { name: "time", description: "Current time" },
        ],
      },
      {
        name: "Media",
        emoji: "🎨",
        commands: [
          { name: "sticker", description: "Turn an image into a sticker" },
          { name: "photo", description: "Turn a sticker into an image" },
          { name: "help", description: "Usage guidance" },
        ],
      },
    ],
  });
}

// Grants coins exactly once per (type, reference). Returns {awarded, balance}.
export async function awardCoinsOnce(svc, { userId, type, amount, reference, description }) {
  const existing = await svc.entities.RewardClaim.filter({ user_id: userId, reward_type: type, reference });
  if (existing.length) {
    const wallet = await ensureWallet(svc, userId);
    return { awarded: false, balance: wallet.balance || 0 };
  }

  const wallet = await ensureWallet(svc, userId);
  const balance = (wallet.balance || 0) + amount;
  await svc.entities.RewardClaim.create({ user_id: userId, reward_type: type, amount, reference, note: description });
  await svc.entities.CoinWallet.update(wallet.id, {
    balance,
    total_earned: (wallet.total_earned || 0) + amount,
  });
  await svc.entities.CoinTransaction.create({
    user_id: userId,
    type,
    amount,
    balance_after: balance,
    description,
    reference,
  });
  return { awarded: true, balance };
}

export async function adjustCoins(svc, { userId, amount, type, description, issuedBy }) {
  const wallet = await ensureWallet(svc, userId);
  const balance = Math.max(0, (wallet.balance || 0) + amount);
  const earned = amount > 0 ? (wallet.total_earned || 0) + amount : wallet.total_earned || 0;
  const spent = amount < 0 ? (wallet.total_spent || 0) + Math.abs(amount) : wallet.total_spent || 0;
  await svc.entities.CoinWallet.update(wallet.id, { balance, total_earned: earned, total_spent: spent });
  await svc.entities.CoinTransaction.create({
    user_id: userId,
    type,
    amount,
    balance_after: balance,
    description,
    issued_by: issuedBy,
  });
  return balance;
}

export async function logActivity(svc, { userId, action, description, category = "system", actor }) {
  return svc.entities.ActivityLog.create({ user_id: userId, action, description, category, actor });
}

export async function notify(svc, { userId, title, body, type = "system", severity = "info", link }) {
  return svc.entities.Notification.create({ user_id: userId, title, body, type, severity, link });
}

export function publicRewardConfig(settings) {
  return {
    signup_bonus: settings.signup_bonus,
    session_reward: settings.session_reward,
    daily_reward: settings.daily_reward,
    referral_reward: settings.referral_reward,
  };
}