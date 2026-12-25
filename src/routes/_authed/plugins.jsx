import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Loader2, Puzzle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { StatusPill } from "@/components/common/StatusPill";
import { installPlugin, listPlugins, togglePluginInstall, uninstallPlugin } from "@/lib/fns/plugins";

export const Route = createFileRoute("/_authed/plugins")({
  ssr: false,
  loader: () => listPlugins(),
  head: () => ({ meta: [{ title: "Plugins" }] }),
  component: PluginsPage,
});

function PluginsPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const install = useServerFn(installPlugin);
  const toggle = useServerFn(togglePluginInstall);
  const uninstall = useServerFn(uninstallPlugin);

  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const installs = data.installs || [];
  const installedIds = new Set(installs.map((row) => row.plugin_id));
  const approved = (data.catalog || []).filter((plugin) => plugin.status === "approved");

  async function run(key, fn, payload) {
    setBusy(key);
    setError("");
    try {
      await fn({ data: payload });
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "That action failed.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plugins"
        description="Approved extensions you can switch on for your bot. Only verified plugins run."
        eyebrow="Automation"
      />

      {error && (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="available" className="space-y-4">
        <TabsList>
          <TabsTrigger value="available">Available</TabsTrigger>
          <TabsTrigger value="installed">Installed ({installs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="available">
          {approved.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {approved.map((plugin) => (
                <Card key={plugin.id} className="surface surface-hover">
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-aqua/15 text-aqua">
                          <Puzzle className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="font-heading text-sm font-semibold">{plugin.name}</p>
                          <p className="text-xs text-muted-foreground">
                            v{plugin.version} · {plugin.author}
                          </p>
                        </div>
                      </div>
                      {plugin.verified && <ShieldCheck className="h-4 w-4 text-success" />}
                    </div>
                    <p className="text-sm text-muted-foreground">{plugin.description}</p>
                    <div className="flex items-center justify-between">
                      <Badge variant="secondary" className="capitalize">
                        {plugin.category}
                      </Badge>
                      <Button
                        size="sm"
                        className={installedIds.has(plugin.id) ? "" : "btn-gradient"}
                        variant={installedIds.has(plugin.id) ? "outline" : "default"}
                        disabled={busy !== "" || installedIds.has(plugin.id)}
                        onClick={() => run(`install:${plugin.id}`, install, { plugin_id: plugin.id })}
                      >
                        {busy === `install:${plugin.id}` && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {installedIds.has(plugin.id) ? "Installed" : "Install"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState icon={Puzzle} title="No approved plugins yet" description="Plugins appear here once an administrator approves them." />
          )}
        </TabsContent>

        <TabsContent value="installed">
          {installs.length ? (
            <Card className="surface">
              <CardContent className="divide-y divide-border/60 p-0">
                {installs.map((row) => {
                  const plugin = (data.catalog || []).find((item) => item.id === row.plugin_id);
                  return (
                    <div key={row.id} className="flex flex-wrap items-center gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{row.plugin_name || plugin?.name}</p>
                        <p className="text-xs text-muted-foreground">{plugin?.description || row.plugin_slug}</p>
                        {row.last_error && <p className="mt-1 text-xs text-destructive">{row.last_error}</p>}
                      </div>
                      <div className="flex items-center gap-3">
                        {plugin && <StatusPill status={plugin.status} />}
                        <Switch
                          checked={Boolean(row.enabled)}
                          disabled={busy !== ""}
                          onCheckedChange={(value) => run(`toggle:${row.id}`, toggle, { id: row.id, enabled: value })}
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy !== ""}
                          onClick={() => run(`remove:${row.id}`, uninstall, { id: row.id })}
                        >
                          {busy === `remove:${row.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Remove"}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ) : (
            <EmptyState icon={Puzzle} title="Nothing installed" description="Install an approved plugin to extend your bot." />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}