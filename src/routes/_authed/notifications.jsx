import { useState } from "react";
import { createFileRoute, useRouter, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { listNotifications, markAllNotificationsRead, markNotificationRead } from "@/lib/fns/account";

export const Route = createFileRoute("/_authed/notifications")({
  ssr: false,
  loader: () => listNotifications(),
  head: () => ({ meta: [{ title: "Notifications" }] }),
  component: NotificationsPage,
});

const SEVERITY = {
  info: "outline",
  success: "default",
  warning: "secondary",
  error: "destructive",
};

function NotificationsPage() {
  const rows = Route.useLoaderData();
  const router = useRouter();
  const markOne = useServerFn(markNotificationRead);
  const markAll = useServerFn(markAllNotificationsRead);
  const [busy, setBusy] = useState(false);

  const unread = rows.filter((row) => !row.read).length;

  async function run(fn, payload) {
    setBusy(true);
    try {
      await fn(payload ? { data: payload } : {});
      await router.invalidate();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description={unread ? `${unread} unread update${unread === 1 ? "" : "s"}` : "You are all caught up."}
        eyebrow="Activity"
        actions={
          <Button variant="outline" onClick={() => run(markAll)} disabled={busy || unread === 0}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />}
            Mark all read
          </Button>
        }
      />

      {rows.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications yet" description="Connection changes, rewards and command updates will appear here." />
      ) : (
        <Card className="surface">
          <CardContent className="divide-y divide-border/60 p-0">
            {rows.map((row) => (
              <div key={row.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {!row.read && <span className="h-1.5 w-1.5 rounded-full bg-grape" />}
                    <p className="font-medium">{row.title}</p>
                    <Badge variant={SEVERITY[row.severity] ?? "outline"} className="capitalize">
                      {row.type}
                    </Badge>
                  </div>
                  {row.body && <p className="mt-1 text-sm text-muted-foreground">{row.body}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {new Date(row.created_date).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {row.link && (
                    <Button asChild size="sm" variant="ghost">
                      <Link to={row.link}>Open</Link>
                    </Button>
                  )}
                  {!row.read && (
                    <Button size="sm" variant="ghost" onClick={() => run(markOne, { id: row.id })} disabled={busy}>
                      Mark read
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}