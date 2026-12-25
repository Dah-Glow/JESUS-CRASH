import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Coins, Loader2, Save, ShieldCheck, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { AdminsOnly } from "@/components/admin/AdminShell";
import { adminOverview, adminSaveSettings } from "@/lib/fns/admin";

export const Route = createFileRoute("/_authed/admin/")({
  ssr: false,
  loader: async () => {
    try {
      return { data: await adminOverview(), forbidden: false };
    } catch (error) {
      if (error?.status === 403) return { data: null, forbidden: true };
      throw error;
    }
  },
  head: () => ({ meta: [{ title: "Admin overview" }] }),
  component: AdminOverviewPage,
});

function AdminOverviewPage() {
  const { data, forbidden } = Route.useLoaderData();
  const router = useRouter();
  const saveSettings = useServerFn(adminSaveSettings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(() => ({
    signup_bonus: String(data?.settings?.signup_bonus ?? 200),
    session_reward: String(data?.settings?.session_reward ?? 50),
    daily_reward: String(data?.settings?.daily_reward ?? 25),
    referral_reward: String(data?.settings?.referral_reward ?? 100),
    pairing_code_ttl_minutes: String(data?.settings?.pairing_code_ttl_minutes ?? 20),
    platform_name: String(data?.settings?.platform_name ?? "Jesus Crash V2"),
    maintenance_mode: String(data?.settings?.maintenance_mode ?? "false") === "true",
  }));

  if (forbidden) return <AdminsOnly />;

  async function handleSettings(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await saveSettings({
        data: {
          updates: [
            { key: "signup_bonus", value: form.signup_bonus, value_type: "number", category: "rewards", label: "Signup bonus" },
            { key: "session_reward", value: form.session_reward, value_type: "number", category: "rewards", label: "Session reward" },
            { key: "daily_reward", value: form.daily_reward, value_type: "number", category: "rewards", label: "Daily reward" },
            { key: "referral_reward", value: form.referral_reward, value_type: "number", category: "rewards", label: "Referral reward" },
            {
              key: "pairing_code_ttl_minutes",
              value: form.pairing_code_ttl_minutes,
              value_type: "number",
              category: "platform",
              label: "Pairing code lifetime (minutes)",
            },
            { key: "platform_name", value: form.platform_name, value_type: "string", category: "platform", label: "Platform name" },
            {
              key: "maintenance_mode",
              value: form.maintenance_mode ? "true" : "false",
              value_type: "boolean",
              category: "platform",
              label: "Maintenance mode",
            },
          ],
        },
      });
      toast.success("Platform settings saved");
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "Could not save platform settings.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Overview" description="Platform health, rewards and the controls only admins see." eyebrow="Administration" />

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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Users & coins", to: "/admin/users", hint: "Roles, suspensions, balances" },
          { label: "Command center", to: "/admin/commands", hint: "Catalogue and executions" },
          { label: "GitHub", to: "/admin/github", hint: "Publish files to the repository" },
          { label: "System logs", to: "/admin/logs", hint: "Everything that happened" },
        ].map((tile) => (
          <Link key={tile.to} to={tile.to} className="surface surface-hover block p-4">
            <p className="font-heading text-sm font-semibold">{tile.label}</p>
            <p className="mt-1 text-xs text-muted-foreground">{tile.hint}</p>
          </Link>
        ))}
      </div>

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
                    value={form[field.key]}
                    onChange={(event) => setForm((current) => ({ ...current, [field.key]: event.target.value }))}
                  />
                </div>
              ))}
              <div className="space-y-2">
                <Label htmlFor="platform_name">Platform name</Label>
                <Input
                  id="platform_name"
                  value={form.platform_name}
                  onChange={(event) => setForm((current) => ({ ...current, platform_name: event.target.value }))}
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border/70 px-4 py-3">
              <div>
                <p className="text-sm font-medium">Maintenance mode</p>
                <p className="text-xs text-muted-foreground">Show a maintenance notice to regular users</p>
              </div>
              <Switch
                checked={form.maintenance_mode}
                onCheckedChange={(value) => setForm((current) => ({ ...current, maintenance_mode: value }))}
              />
            </div>

            <Button type="submit" className="btn-gradient" disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save platform settings
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}