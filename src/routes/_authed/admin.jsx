import { useMemo, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Coins,
  Loader2,
  Puzzle,
  Save,
  Search,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/PageHeader";
import GithubPublishPanel from "@/components/admin/GithubPublishPanel";
import { StatCard } from "@/components/common/StatCard";
import { StatusPill } from "@/components/common/StatusPill";
import {
  adminAdjustCoins,
  adminOverview,
  adminPlugins,
  adminSaveSettings,
  adminSetPluginStatus,
  adminUpdateUser,
} from "@/lib/fns/admin";

export const Route = createFileRoute("/_authed/admin")({
  ssr: false,
  loader: async () => {
    try {
      return { data: await adminOverview(), forbidden: false };
    } catch (error) {
      if (error?.status === 403) return { data: null, forbidden: true };
      throw error;
    }
  },
  head: () => ({ meta: [{ title: "Admin Console" }] }),
  component: AdminPage,
});

function AdminPage() {
  const { data, forbidden } = Route.useLoaderData();
  const router = useRouter();
  const adjust = useServerFn(adminAdjustCoins);
  const updateUser = useServerFn(adminUpdateUser);
  const saveSettings = useServerFn(adminSaveSettings);
  const setPluginStatus = useServerFn(adminSetPluginStatus);
  const loadPlugins = useServerFn(adminPlugins);

  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [coinTarget, setCoinTarget] = useState(null);
  const [coinForm, setCoinForm] = useState({ amount: "", note: "" });
  const [plugins, setPlugins] = useState(null);
  const [settingsForm, setSettingsForm] = useState(() => ({
    signup_bonus: String(data?.settings?.signup_bonus ?? 200),
    session_reward: String(data?.settings?.session_reward ?? 50),
    daily_reward: String(data?.settings?.daily_reward ?? 25),
    referral_reward: String(data?.settings?.referral_reward ?? 100),
    pairing_code_ttl_minutes: String(data?.settings?.pairing_code_ttl_minutes ?? 20),
    platform_name: String(data?.settings?.platform_name ?? "Jesus Crash V2"),
    maintenance_mode: String(data?.settings?.maintenance_mode ?? "false") === "true",
  }));

  const users = data?.users || [];
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return users;
    return users.filter(
      (row) =>
        (row.email || "").toLowerCase().includes(term) ||
        (row.full_name || "").toLowerCase().includes(term) ||
        (row.username || "").toLowerCase().includes(term)
    );
  }, [users, query]);

  if (forbidden) {
    return (
      <div className="space-y-6">
        <PageHeader title="Admin Console" description="Restricted area." eyebrow="Administration" />
        <Card className="surface">
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <ShieldCheck className="h-8 w-8 text-muted-foreground" />
            <p className="font-heading text-sm font-semibold">Administrators only</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Your account does not have administrator access. Ask a workspace admin to grant it if you need it.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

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

  async function openPlugins() {
    if (plugins) return;
    try {
      setPlugins(await loadPlugins());
    } catch (err) {
      setError(err?.message || "Could not load plugins.");
    }
  }

  async function handleSettings(event) {
    event.preventDefault();
    const updates = [
      { key: "signup_bonus", value: settingsForm.signup_bonus, value_type: "number", category: "rewards", label: "Signup bonus" },
      { key: "session_reward", value: settingsForm.session_reward, value_type: "number", category: "rewards", label: "Session reward" },
      { key: "daily_reward", value: settingsForm.daily_reward, value_type: "number", category: "rewards", label: "Daily reward" },
      { key: "referral_reward", value: settingsForm.referral_reward, value_type: "number", category: "rewards", label: "Referral reward" },
      {
        key: "pairing_code_ttl_minutes",
        value: settingsForm.pairing_code_ttl_minutes,
        value_type: "number",
        category: "platform",
        label: "Pairing code lifetime (minutes)",
      },
      { key: "platform_name", value: settingsForm.platform_name, value_type: "string", category: "platform", label: "Platform name" },
      {
        key: "maintenance_mode",
        value: settingsForm.maintenance_mode ? "true" : "false",
        value_type: "boolean",
        category: "platform",
        label: "Maintenance mode",
      },
    ];
    setBusy("settings");
    setError("");
    try {
      await saveSettings({ data: { updates } });
      toast.success("Platform settings saved");
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "Could not save platform settings.");
    } finally {
      setBusy("");
    }
  }

  async function handleAdjust(event) {
    event.preventDefault();
    const amount = Number(coinForm.amount);
    if (!Number.isFinite(amount) || amount === 0) {
      setError("Enter a positive or negative whole number of coins.");
      return;
    }
    await run("coins", adjust, {
      user_id: coinTarget.id,
      amount: Math.trunc(amount),
      note: coinForm.note || undefined,
    });
    setCoinTarget(null);
    setCoinForm({ amount: "", note: "" });
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Admin Console" description="Users, balances, rewards and platform health." eyebrow="Administration" />

      {error && (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Users" value={data.stats?.totalUsers ?? 0} tone="grape" icon={Users} />
        <StatCard label="Connected sessions" value={data.stats?.connectedSessions ?? 0} tone="aqua" icon={ShieldCheck} />
        <StatCard label="Coins in circulation" value={data.stats?.coinsInCirculation ?? 0} tone="magenta" icon={Wallet} />
        <StatCard label="Command runs" value={data.stats?.executions ?? 0} tone="azure" icon={Coins} />
      </div>

      <Tabs defaultValue="users" className="space-y-4">
        <TabsList>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="settings">Rewards &amp; platform</TabsTrigger>
          <TabsTrigger value="plugins" onClick={openPlugins}>
            Plugins
          </TabsTrigger>
          <TabsTrigger value="github">GitHub</TabsTrigger>
          <TabsTrigger value="logs">System logs</TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search users" className="h-10 pl-9" />
          </div>

          <Card className="surface">
            <CardContent className="p-0">
              <div className="divide-y divide-border/60">
                {filtered.map((row) => (
                  <div key={row.id} className="flex flex-wrap items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{row.full_name || row.email}</p>
                        <Badge variant="secondary" className="capitalize">
                          {row.role}
                        </Badge>
                        {row.suspended && <Badge variant="destructive">Suspended</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {row.email} · {row.username || "no username"} · {row.sessions} session(s) · {row.balance} coins
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Select
                        value={row.role}
                        onValueChange={(value) => run(`role:${row.id}`, updateUser, { user_id: row.id, role: value })}
                      >
                        <SelectTrigger className="h-8 w-28">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="user">User</SelectItem>
                          <SelectItem value="admin">Admin</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button size="sm" variant="outline" onClick={() => setCoinTarget(row)}>
                        Coins
                      </Button>
                      <Button
                        size="sm"
                        variant={row.suspended ? "default" : "destructive"}
                        disabled={busy !== ""}
                        onClick={() => run(`suspend:${row.id}`, updateUser, { user_id: row.id, suspended: !row.suspended })}
                      >
                        {busy === `suspend:${row.id}` && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {row.suspended ? "Reactivate" : "Suspend"}
                      </Button>
                    </div>
                  </div>
                ))}
                {filtered.length === 0 && <p className="p-6 text-sm text-muted-foreground">No users match that search.</p>}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings">
          <Card className="surface">
            <CardContent className="p-6">
              <form onSubmit={handleSettings} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { key: "signup_bonus", label: "Signup bonus" },
                    { key: "session_reward", label: "Session reward" },
                    { key: "daily_reward", label: "Daily reward" },
                    { key: "referral_reward", label: "Referral reward" },
                    { key: "pairing_code_ttl_minutes", label: "Pairing code minutes" },
                  ].map((field) => (
                    <div key={field.key} className="space-y-2">
                      <Label htmlFor={field.key}>{field.label}</Label>
                      <Input
                        id={field.key}
                        type="number"
                        min={0}
                        value={settingsForm[field.key]}
                        onChange={(event) =>
                          setSettingsForm((current) => ({ ...current, [field.key]: event.target.value }))
                        }
                      />
                    </div>
                  ))}
                  <div className="space-y-2">
                    <Label htmlFor="platform_name">Platform name</Label>
                    <Input
                      id="platform_name"
                      value={settingsForm.platform_name}
                      onChange={(event) => setSettingsForm((current) => ({ ...current, platform_name: event.target.value }))}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border/70 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium">Maintenance mode</p>
                    <p className="text-xs text-muted-foreground">Show a maintenance notice to regular users</p>
                  </div>
                  <Switch
                    checked={settingsForm.maintenance_mode}
                    onCheckedChange={(value) => setSettingsForm((current) => ({ ...current, maintenance_mode: value }))}
                  />
                </div>
                <Button type="submit" className="btn-gradient" disabled={busy !== ""}>
                  {busy === "settings" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save platform settings
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="plugins">
          <Card className="surface">
            <CardContent className="p-0">
              {plugins?.length ? (
                <div className="divide-y divide-border/60">
                  {plugins.map((plugin) => (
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
                        <Button
                          size="sm"
                          disabled={busy !== ""}
                          onClick={() => {
                            run(`plugin:${plugin.id}`, setPluginStatus, { plugin_id: plugin.id, status: "approved" }).then(() =>
                              setPlugins(null)
                            );
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy !== ""}
                          onClick={() => {
                            run(`plugin:${plugin.id}`, setPluginStatus, { plugin_id: plugin.id, status: "rejected" }).then(() =>
                              setPlugins(null)
                            );
                          }}
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="p-6 text-sm text-muted-foreground">No plugins in the catalog yet.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="github">
          <GithubPublishPanel />
        </TabsContent>

        <TabsContent value="logs">
          <Card className="surface">
            <CardContent className="p-0">
              <div className="divide-y divide-border/60">
                {(data.logs || []).map((row) => (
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
                {(data.logs || []).length === 0 && <p className="p-6 text-sm text-muted-foreground">No system activity yet.</p>}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(coinTarget)} onOpenChange={(open) => !open && setCoinTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adjust coins</DialogTitle>
            <DialogDescription>
              {coinTarget ? `${coinTarget.full_name || coinTarget.email} · current balance ${coinTarget.balance}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAdjust} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="amount">Amount</Label>
              <Input
                id="amount"
                type="number"
                value={coinForm.amount}
                onChange={(event) => setCoinForm((current) => ({ ...current, amount: event.target.value }))}
                placeholder="e.g. 100 or -50"
              />
              <p className="text-xs text-muted-foreground">Negative values deduct coins.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="note">Note</Label>
              <Input
                id="note"
                value={coinForm.note}
                onChange={(event) => setCoinForm((current) => ({ ...current, note: event.target.value }))}
                placeholder="Reason for this adjustment"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setCoinTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" className="btn-gradient" disabled={busy !== ""}>
                {busy === "coins" && <Loader2 className="h-4 w-4 animate-spin" />}
                Apply
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}