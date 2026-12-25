import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, KeyRound, Save, Settings2 } from "lucide-react";
import { adminSaveSetting, adminSystem } from "@/lib/fns/admin";
import { PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import MegaBackupCard from "@/components/app/admin/MegaBackupCard";

export const Route = createFileRoute("/_authed/admin/settings")({
  loader: () => adminSystem(),
  component: AdminSettings,
});

const KNOWN = [
  { key: "platform_name", label: "Platform name", placeholder: "JESUS-CRASH-V2", description: "Shown in emails and the dashboard header." },
  { key: "support_email", label: "Support email", placeholder: "support@example.com", description: "Where members are pointed for help." },
  { key: "session_limit_per_user", label: "Sessions per member", placeholder: "5", description: "Soft limit shown in the connect flow." },
  { key: "welcome_coins", label: "Welcome coins", placeholder: "200", description: "Coins credited when a wallet is first created." },
];

function AdminSettings() {
  const { settings, health } = Route.useLoaderData();
  const router = useRouter();
  const [values, setValues] = useState(() =>
    Object.fromEntries(settings.map((s) => [s.key, s.value])),
  );
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const doSave = useServerFn(adminSaveSetting);

  const save = async (key, label) => {
    setBusy(key);
    setMessage("");
    try {
      await doSave({ data: { key, value: values[key] || "", description: label } });
      setMessage(`${label} saved.`);
      await router.invalidate();
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Configuration"
        title="Application settings"
        description="Platform-wide values stored in the database. Secrets are never stored here — they live in the app secrets."
      />

      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200">
          <Check className="h-3.5 w-3.5" /> {message}
        </div>
      )}

      <div className="grid gap-3">
        {KNOWN.map((s) => (
          <div key={s.key} className="surface rounded-2xl p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex-1">
                <Label className="text-[11px] uppercase tracking-wider text-white/40">{s.label}</Label>
                <Input
                  value={values[s.key] || ""}
                  onChange={(e) => setValues((v) => ({ ...v, [s.key]: e.target.value }))}
                  placeholder={s.placeholder}
                  className="mt-1.5 border-white/12 bg-white/[0.03] text-white placeholder:text-white/25"
                />
                <p className="mt-1 text-[10.5px] text-white/25">{s.description}</p>
              </div>
              <Button
                onClick={() => save(s.key, s.label)}
                disabled={busy === s.key}
                className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white"
              >
                <Save className="mr-1.5 h-3.5 w-3.5" /> Save
              </Button>
            </div>
          </div>
        ))}
      </div>

      <MegaBackupCard />

      <div className="surface rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-cyan-300" />
          <h2 className="font-display text-[14px] font-semibold text-white">Backend secrets</h2>
        </div>
        <p className="mt-2 text-[12px] leading-relaxed text-white/45">
          The backend URL and shared secret are environment secrets, not database records. Set them in the app's
          Secrets page so they never appear in the browser.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <StatusPill status={health.configured ? "success" : "failed"} label={health.configured ? "secret configured" : "secret missing"} />
          <StatusPill status={health.online ? "success" : "warning"} label={health.online ? "backend online" : "backend unreachable"} />
        </div>
        <div className="mt-3 space-y-1 font-mono text-[11.5px] text-white/40">
          <p>WHATSAPP_BACKEND_URL</p>
          <p>WHATSAPP_BACKEND_SECRET</p>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-[12px] text-white/40">
        <Settings2 className="mt-0.5 h-4 w-4 shrink-0 text-white/30" />
        Settings are stored per key and read by the server functions. Changing them never touches a member's WhatsApp
        credentials.
      </div>
    </div>
  );
}