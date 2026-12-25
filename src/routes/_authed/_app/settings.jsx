import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Save, Settings as SettingsIcon } from "lucide-react";
import { getBotSettings, saveBotSettings } from "@/lib/fns/user";
import { PageHeader } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

export const Route = createFileRoute("/_authed/_app/settings")({
  loader: () => getBotSettings(),
  component: BotSettingsPage,
});

const inputClass = "border-white/12 bg-white/[0.03] text-white placeholder:text-white/25";

function Row({ title, description, children }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-white/6 py-3.5 last:border-0">
      <div>
        <p className="text-[13px] font-medium text-white/85">{title}</p>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-white/35">{description}</p>
      </div>
      {children}
    </div>
  );
}

function BotSettingsPage() {
  const { settings } = Route.useLoaderData();
  const router = useRouter();
  const [form, setForm] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const doSave = useServerFn(saveBotSettings);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const save = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await doSave({
        data: {
          bot_name: form.bot_name || "JESUS-CRASH-V2 Bot",
          prefix: form.prefix || ".",
          owner_name: form.owner_name || "",
          description: form.description || "",
          welcome_message: form.welcome_message || "",
          goodbye_message: form.goodbye_message || "",
          group_rules: form.group_rules || "",
          auto_reply_enabled: Boolean(form.auto_reply_enabled),
          auto_react_enabled: Boolean(form.auto_react_enabled),
          notifications_enabled: Boolean(form.notifications_enabled),
        },
      });
      setMessage("Settings saved.");
      await router.invalidate();
    } catch (e) {
      setError(e?.message || "Could not save settings.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Configuration"
        title="Bot settings"
        description="Identity, messaging and automation for your sessions. Only safe, authorised automation is available."
        actions={
          <Button size="sm" onClick={save} disabled={busy} className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
            {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
            Save changes
          </Button>
        }
      />

      {error && (
        <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">{error}</div>
      )}
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200">
          <Check className="h-3.5 w-3.5" /> {message}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="surface rounded-2xl p-5">
          <div className="mb-4 flex items-center gap-2">
            <SettingsIcon className="h-4 w-4 text-violet-300" />
            <h2 className="font-display text-[14px] font-semibold text-white">Identity</h2>
          </div>
          <div className="space-y-4">
            <div>
              <Label className="text-[11px] uppercase tracking-wider text-white/40">Bot name</Label>
              <Input value={form.bot_name || ""} onChange={(e) => set("bot_name", e.target.value)} className={`mt-1.5 ${inputClass}`} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[11px] uppercase tracking-wider text-white/40">Prefix</Label>
                <Input value={form.prefix || "."} maxLength={3} onChange={(e) => set("prefix", e.target.value)} className={`mt-1.5 ${inputClass}`} />
              </div>
              <div>
                <Label className="text-[11px] uppercase tracking-wider text-white/40">Owner name</Label>
                <Input value={form.owner_name || ""} onChange={(e) => set("owner_name", e.target.value)} className={`mt-1.5 ${inputClass}`} />
              </div>
            </div>
            <div>
              <Label className="text-[11px] uppercase tracking-wider text-white/40">Description</Label>
              <Textarea value={form.description || ""} rows={2} onChange={(e) => set("description", e.target.value)} className={`mt-1.5 ${inputClass}`} />
            </div>
          </div>
        </div>

        <div className="surface rounded-2xl p-5">
          <h2 className="mb-4 font-display text-[14px] font-semibold text-white">Messages</h2>
          <div className="space-y-4">
            <div>
              <Label className="text-[11px] uppercase tracking-wider text-white/40">Welcome message</Label>
              <Textarea value={form.welcome_message || ""} rows={3} onChange={(e) => set("welcome_message", e.target.value)} className={`mt-1.5 ${inputClass}`} />
            </div>
            <div>
              <Label className="text-[11px] uppercase tracking-wider text-white/40">Goodbye message</Label>
              <Textarea value={form.goodbye_message || ""} rows={2} onChange={(e) => set("goodbye_message", e.target.value)} className={`mt-1.5 ${inputClass}`} />
            </div>
            <div>
              <Label className="text-[11px] uppercase tracking-wider text-white/40">Group rules</Label>
              <Textarea value={form.group_rules || ""} rows={4} onChange={(e) => set("group_rules", e.target.value)} className={`mt-1.5 ${inputClass}`} />
            </div>
          </div>
        </div>
      </div>

      <div className="surface rounded-2xl p-5">
        <h2 className="mb-2 font-display text-[14px] font-semibold text-white">Automation & notifications</h2>
        <Row title="Auto-replies" description="Reply to direct messages that aren't commands using your welcome message.">
          <Switch checked={Boolean(form.auto_reply_enabled)} onCheckedChange={(v) => set("auto_reply_enabled", v)} />
        </Row>
        <Row title="Auto-reactions" description="React to command messages with a matching emoji.">
          <Switch checked={Boolean(form.auto_react_enabled)} onCheckedChange={(v) => set("auto_react_enabled", v)} />
        </Row>
        <Row title="Dashboard notifications" description="Create in-app notifications for connections, rewards and errors.">
          <Switch checked={Boolean(form.notifications_enabled)} onCheckedChange={(v) => set("notifications_enabled", v)} />
        </Row>
      </div>

      <p className="text-[11px] text-white/25">
        Command permissions are managed by the platform owner in the Admin Console. Arbitrary JavaScript and
        user-uploaded plugins are never accepted.
      </p>
    </div>
  );
}