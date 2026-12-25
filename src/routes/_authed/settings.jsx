import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader } from "@/components/common/PageHeader";
import { getBotSettings, saveBotSettings } from "@/lib/fns/settings";

export const Route = createFileRoute("/_authed/settings")({
  ssr: false,
  loader: () => getBotSettings(),
  head: () => ({ meta: [{ title: "Bot Settings" }] }),
  component: SettingsPage,
});

const TIMEZONES = ["UTC", "America/Port-au-Prince", "America/New_York", "America/Sao_Paulo", "Europe/London", "Europe/Paris", "Africa/Lagos", "Africa/Nairobi", "Asia/Dubai", "Asia/Kolkata", "Asia/Tokyo", "Australia/Sydney"];
const LANGUAGES = ["en", "fr", "es", "pt", "ht", "ar", "hi", "sw"];

function SettingsPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const save = useServerFn(saveBotSettings);
  const settings = data.settings || {};

  const [form, setForm] = useState({
    bot_name: settings.bot_name || "Jesus Crash V2",
    bot_image_url: settings.bot_image_url || "",
    owner_name: settings.owner_name || "",
    prefix: settings.prefix || ".",
    language: settings.language || "en",
    mode: settings.mode || "private",
    auto_reactions: settings.auto_reactions !== false,
    reaction_emoji: settings.reaction_emoji || "⚡",
    welcome_message: settings.welcome_message || "",
    goodbye_message: settings.goodbye_message || "",
    rules: settings.rules || "",
    timezone: settings.timezone || "UTC",
    notify_connections: settings.notify_connections !== false,
    notify_coins: settings.notify_coins !== false,
    notify_errors: settings.notify_errors !== false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function set(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await save({ data: form });
      toast.success("Bot settings saved");
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "Could not save your settings.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Bot Settings" description="How your bot introduces itself and answers in WhatsApp." eyebrow="Account" />

      {error && (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card className="surface">
          <CardContent className="space-y-4 p-6">
            <p className="font-heading text-sm font-semibold">Identity</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="bot_name">Bot display name</Label>
                <Input id="bot_name" value={form.bot_name} onChange={(event) => set("bot_name", event.target.value)} maxLength={40} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="owner_name">Owner name</Label>
                <Input id="owner_name" value={form.owner_name} onChange={(event) => set("owner_name", event.target.value)} maxLength={40} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="bot_image_url">Bot profile image URL</Label>
                <Input id="bot_image_url" value={form.bot_image_url} onChange={(event) => set("bot_image_url", event.target.value)} placeholder="https://…" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="surface">
          <CardContent className="space-y-4 p-6">
            <p className="font-heading text-sm font-semibold">Behaviour</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="prefix">Command prefix</Label>
                <Input id="prefix" value={form.prefix} onChange={(event) => set("prefix", event.target.value)} maxLength={3} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label>Language</Label>
                <Select value={form.language} onValueChange={(value) => set("language", value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LANGUAGES.map((code) => (
                      <SelectItem key={code} value={code} className="uppercase">
                        {code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Mode</Label>
                <Select value={form.mode} onValueChange={(value) => set("mode", value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="private">Private</SelectItem>
                    <SelectItem value="public">Public</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Timezone</Label>
                <Select value={form.timezone} onValueChange={(value) => set("timezone", value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIMEZONES.map((zone) => (
                      <SelectItem key={zone} value={zone}>
                        {zone}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="reaction_emoji">Reaction emoji</Label>
                <Input
                  id="reaction_emoji"
                  value={form.reaction_emoji}
                  onChange={(event) => set("reaction_emoji", event.target.value)}
                  maxLength={8}
                  className="w-24 text-center text-xl"
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border/70 px-4 py-3">
                <div>
                  <p className="text-sm font-medium">Auto reactions</p>
                  <p className="text-xs text-muted-foreground">React before replying</p>
                </div>
                <Switch checked={form.auto_reactions} onCheckedChange={(value) => set("auto_reactions", value)} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="welcome_message">Welcome message</Label>
                <Textarea id="welcome_message" rows={3} maxLength={500} value={form.welcome_message} onChange={(event) => set("welcome_message", event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="goodbye_message">Goodbye message</Label>
                <Textarea id="goodbye_message" rows={3} maxLength={500} value={form.goodbye_message} onChange={(event) => set("goodbye_message", event.target.value)} />
                <Label htmlFor="rules">Group rules</Label>
                <Textarea id="rules" rows={4} maxLength={1500} value={form.rules} onChange={(event) => set("rules", event.target.value)} />
                <p className="text-xs text-muted-foreground">Shown when a group member sends the .rules command.</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="surface">
          <CardContent className="space-y-4 p-6">
            <p className="font-heading text-sm font-semibold">Notifications</p>
            {[
              { key: "notify_connections", label: "Connection changes", hint: "When a session connects or drops" },
              { key: "notify_coins", label: "Coin rewards", hint: "When coins are credited" },
              { key: "notify_errors", label: "Command errors", hint: "When a command fails in WhatsApp" },
            ].map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-4 rounded-lg border border-border/70 px-4 py-3">
                <div>
                  <p className="text-sm font-medium">{row.label}</p>
                  <p className="text-xs text-muted-foreground">{row.hint}</p>
                </div>
                <Switch checked={Boolean(form[row.key])} onCheckedChange={(value) => set(row.key, value)} />
              </div>
            ))}
          </CardContent>
        </Card>

        <Button type="submit" className="btn-gradient" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save settings
        </Button>
      </form>
    </div>
  );
}