import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Bell, CheckCheck } from "lucide-react";
import { listNotifications, markNotificationRead } from "@/lib/fns/user";
import { EmptyState, PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/_app/notifications")({
  loader: () => listNotifications(),
  component: NotificationsPage,
});

function NotificationsPage() {
  const { notifications, unread } = Route.useLoaderData();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const doMark = useServerFn(markNotificationRead);

  const markAll = async () => {
    setBusy(true);
    try {
      await doMark({ data: { id: "all", all: true } });
      await router.invalidate();
    } finally {
      setBusy(false);
    }
  };

  const markOne = async (id) => {
    await doMark({ data: { id } });
    await router.invalidate();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description="Connection events, command activity, rewards and account security notices."
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={markAll}
            disabled={busy || unread === 0}
            className="border-white/12 bg-white/[0.03] text-white/70 hover:text-white"
          >
            <CheckCheck className="mr-1.5 h-3.5 w-3.5" /> Mark all read
          </Button>
        }
      />

      <p className="text-[11.5px] text-white/35">
        {unread > 0 ? `${unread} unread` : "You're all caught up."}
      </p>

      {notifications.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications" description="Session connections and reward claims will show up here." />
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={cn(
                "surface flex items-start justify-between gap-3 rounded-xl p-4",
                !n.read && "border-violet-400/25",
              )}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className={cn("text-[13px]", n.read ? "text-white/65" : "font-medium text-white")}>{n.title}</p>
                  <StatusPill status={n.type} />
                  {!n.read && <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />}
                </div>
                <p className="mt-1 text-[12px] leading-relaxed text-white/45">{n.message}</p>
                <p className="mt-1.5 text-[10.5px] text-white/25">{fmtDateTime(n.created_date)}</p>
              </div>
              {!n.read && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => markOne(n.id)}
                  className="shrink-0 text-[11px] text-white/40 hover:bg-white/5 hover:text-white"
                >
                  Mark read
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}