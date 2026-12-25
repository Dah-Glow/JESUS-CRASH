import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Puzzle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusPill } from "@/components/common/StatusPill";
import { AdminsOnly } from "@/components/admin/AdminShell";
import { adminPlugins, adminSetPluginStatus } from "@/lib/fns/admin";

export const Route = createFileRoute("/_authed/admin/plugins")({
  ssr: false,
  loader: async () => {
    try {
      return { plugins: await adminPlugins(), forbidden: false };
    } catch (error) {
      if (error?.status === 403) return { plugins: [], forbidden: true };
      throw error;
    }
  },
  head: () => ({ meta: [{ title: "Plugins" }] }),
  component: AdminPluginsPage,
});

function AdminPluginsPage() {
  const { plugins, forbidden } = Route.useLoaderData();
  const router = useRouter();
  const setStatus = useServerFn(adminSetPluginStatus);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  if (forbidden) return <AdminsOnly />;

  async function review(plugin, status) {
    setBusy(plugin.id);
    setError("");
    try {
      await setStatus({ data: { plugin_id: plugin.id, status } });
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "Could not update that plugin.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Plugins" description="Approve or reject what users submitted to the catalog." eyebrow="Administration" />

      {error && (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card className="surface">
        <CardContent className="divide-y divide-border/60 p-0">
          {(plugins || []).map((plugin) => (
            <div key={plugin.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Puzzle className="h-4 w-4 text-muted-foreground" />
                  <p className="font-medium">{plugin.name}</p>
                  <StatusPill status={plugin.status} />
                </div>
                <p className="text-xs text-muted-foreground">{plugin.description}</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" disabled={busy !== ""} onClick={() => review(plugin, "approved")}>
                  Approve
                </Button>
                <Button size="sm" variant="outline" disabled={busy !== ""} onClick={() => review(plugin, "rejected")}>
                  Reject
                </Button>
              </div>
            </div>
          ))}
          {(plugins || []).length === 0 && <p className="p-6 text-sm text-muted-foreground">No plugins in the catalog yet.</p>}
        </CardContent>
      </Card>
    </div>
  );
}