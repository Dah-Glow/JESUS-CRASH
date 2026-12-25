import { createFileRoute } from "@tanstack/react-router";
import { Activity } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { listActivityLogs } from "@/lib/fns/account";

export const Route = createFileRoute("/_authed/activity")({
  ssr: false,
  loader: () => listActivityLogs(),
  head: () => ({ meta: [{ title: "Activity Logs" }] }),
  component: ActivityPage,
});

const CATEGORY_TONE = {
  auth: "outline",
  session: "default",
  command: "secondary",
  coins: "default",
  settings: "outline",
  admin: "destructive",
  system: "outline",
};

function ActivityPage() {
  const rows = Route.useLoaderData();

  return (
    <div className="space-y-6">
      <PageHeader title="Activity Logs" description="Everything that happened on your account, newest first." eyebrow="Activity" />

      {rows.length === 0 ? (
        <EmptyState icon={Activity} title="No activity yet" description="Account, session and command events will be recorded here." />
      ) : (
        <Card className="surface">
          <CardContent className="p-0">
            <ol className="divide-y divide-border/60">
              {rows.map((row) => (
                <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs text-muted-foreground">{row.action}</p>
                    <p className="mt-0.5 text-sm">{row.description}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {new Date(row.created_date).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                  </div>
                  <Badge variant={CATEGORY_TONE[row.category] ?? "outline"} className="capitalize">
                    {row.category}
                  </Badge>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}
    </div>
  );
}