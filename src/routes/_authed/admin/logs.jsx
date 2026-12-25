import { createFileRoute } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/common/PageHeader";
import { AdminsOnly } from "@/components/admin/AdminShell";
import { adminLogs } from "@/lib/fns/admin";

export const Route = createFileRoute("/_authed/admin/logs")({
  ssr: false,
  loader: async () => {
    try {
      return { logs: await adminLogs(), forbidden: false };
    } catch (error) {
      if (error?.status === 403) return { logs: [], forbidden: true };
      throw error;
    }
  },
  head: () => ({ meta: [{ title: "System logs" }] }),
  component: AdminLogsPage,
});

function AdminLogsPage() {
  const { logs, forbidden } = Route.useLoaderData();
  if (forbidden) return <AdminsOnly />;

  return (
    <div className="space-y-6">
      <PageHeader title="System logs" description="Everything happening across the platform." eyebrow="Administration" />

      <Card className="surface">
        <CardContent className="p-0">
          <div className="divide-y divide-border/60">
            {(logs || []).map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-muted-foreground">{row.action}</p>
                  <p className="text-sm">{row.description}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(row.created_date).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                </div>
                <Badge variant="outline" className="capitalize">
                  {row.category}
                </Badge>
              </div>
            ))}
            {(logs || []).length === 0 && <p className="p-6 text-sm text-muted-foreground">No system activity yet.</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}