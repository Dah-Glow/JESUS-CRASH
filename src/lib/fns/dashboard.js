import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { ensureProfile, ensureWallet, getSettingsMap, publicRewardConfig } from "@/lib/server/account.server";

const DAY = 24 * 60 * 60 * 1000;

function buildSeries(executions) {
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date(Date.now() - i * DAY);
    days.push({ key: date.toISOString().slice(0, 10), label: date.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }), count: 0, errors: 0 });
  }
  const index = new Map(days.map((day) => [day.key, day]));
  for (const row of executions) {
    const key = String(row.created_date || "").slice(0, 10);
    const bucket = index.get(key);
    if (!bucket) continue;
    bucket.count += 1;
    if (row.status === "error") bucket.errors += 1;
  }
  return days;
}

export const getDashboard = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const db = context.getBase44();
    const svc = db.asServiceRole;
    const user = context.user;

    const [profile, wallet, settings] = await Promise.all([
      ensureProfile(db, user),
      ensureWallet(svc, user.id),
      getSettingsMap(svc),
    ]);

    const [sessionsPage, executionsPage, activityPage, notificationsPage, unread, customCount, totalCommands] =
      await Promise.all([
        svc.entities.WhatsappSession.filter({ user_id: user.id }, { sort: "-created_date", limit: 8 }),
        svc.entities.CommandExecution.filter({ user_id: user.id }, { sort: "-created_date", limit: 300 }),
        svc.entities.ActivityLog.filter({ user_id: user.id }, { sort: "-created_date", limit: 8 }),
        svc.entities.Notification.filter({ user_id: user.id }, { sort: "-created_date", limit: 4 }),
        svc.entities.Notification.count({ user_id: user.id, read: false }),
        svc.entities.CustomCommand.count({ user_id: user.id }),
        svc.entities.CommandExecution.count({ user_id: user.id }),
      ]);

    const sessions = sessionsPage.items;
    const executions = executionsPage.items;
    const connected = sessions.filter((row) => row.status === "connected");
    const primary = connected[0] || sessions[0] || null;

    let uptimeHours = 0;
    if (connected[0]?.last_connected_at) {
      uptimeHours = Math.max(0, (Date.now() - new Date(connected[0].last_connected_at).getTime()) / (60 * 60 * 1000));
    }

    return {
      profile,
      wallet,
      rewards: publicRewardConfig(settings),
      sessions,
      primary,
      connectedCount: connected.length,
      totalCommands,
      customCount,
      uptimeHours,
      series: buildSeries(executions),
      recentActivity: activityPage.items,
      notifications: notificationsPage.items,
      unread,
      errorCount: executions.filter((row) => row.status === "error").length,
    };
  });