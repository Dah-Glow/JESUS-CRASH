import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Save } from "lucide-react";
import { adminSaveReferralSettings } from "@/lib/fns/admin-referrals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export default function ReferralSettingsForm({ settings }) {
  const router = useRouter();
  const save = useServerFn(adminSaveReferralSettings);
  const [form, setForm] = useState({
    enabled: Boolean(settings.enabled),
    referrer_reward: Number(settings.referrer_reward || 0),
    referred_bonus: Number(settings.referred_bonus || 0),
    min_sessions: Number(settings.min_sessions || 1),
    daily_limit: Number(settings.daily_limit || 20),
    manual_review: Boolean(settings.manual_review),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const set = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await save({ data: form });
      setSaved(true);
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "Could not save the referral settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="surface rounded-2xl p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[14px] font-semibold text-white">Program settings</h2>
          <p className="mt-1 text-[11.5px] text-white/40">Rewards are paid from the existing coin wallet.</p>
        </div>
        <Switch checked={form.enabled} onCheckedChange={(v) => set("enabled", v)} />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="referrer_reward" className="text-[11.5px] text-white/50">Referrer reward (coins)</Label>
          <Input
            id="referrer_reward"
            type="number"
            min={0}
            value={form.referrer_reward}
            onChange={(e) => set("referrer_reward", Number(e.target.value))}
            className="border-white/10 bg-black/30"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="referred_bonus" className="text-[11.5px] text-white/50">Invited user bonus (coins)</Label>
          <Input
            id="referred_bonus"
            type="number"
            min={0}
            value={form.referred_bonus}
            onChange={(e) => set("referred_bonus", Number(e.target.value))}
            className="border-white/10 bg-black/30"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="min_sessions" className="text-[11.5px] text-white/50">Sessions required to qualify</Label>
          <Input
            id="min_sessions"
            type="number"
            min={1}
            max={20}
            value={form.min_sessions}
            onChange={(e) => set("min_sessions", Number(e.target.value))}
            className="border-white/10 bg-black/30"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="daily_limit" className="text-[11.5px] text-white/50">Max referrals per referrer / 24h</Label>
          <Input
            id="daily_limit"
            type="number"
            min={1}
            value={form.daily_limit}
            onChange={(e) => set("daily_limit", Number(e.target.value))}
            className="border-white/10 bg-black/30"
          />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
        <div className="min-w-0">
          <p className="text-[12.5px] text-white/75">Manual review</p>
          <p className="text-[10.5px] text-white/35">Hold rewards until an admin approves each referral.</p>
        </div>
        <Switch checked={form.manual_review} onCheckedChange={(v) => set("manual_review", v)} />
      </div>

      {error && <p className="mt-3 text-[12px] text-rose-300">{error}</p>}
      {saved && <p className="mt-3 text-[12px] text-emerald-300">Settings saved.</p>}

      <Button type="submit" disabled={saving} className="mt-4 w-full bg-gradient-to-r from-violet-600 to-cyan-500 text-white sm:w-auto">
        {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
        Save settings
      </Button>
    </form>
  );
}