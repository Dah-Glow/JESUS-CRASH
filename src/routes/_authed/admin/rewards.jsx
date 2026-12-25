import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Gift, Plus, Save } from "lucide-react";
import { adminRewards, adminSaveReward } from "@/lib/fns/admin";
import { EmptyState, PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { fmtDateTime, fmtNumber } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/rewards")({
  loader: () => adminRewards(),
  component: AdminRewards,
});

const EMPTY = { key: "", title: "", description: "", amount: 50, requirement: "none", active: true };

function AdminRewards() {
  const { rewards, claims } = Route.useLoaderData();
  const router = useRouter();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const doSave = useServerFn(adminSaveReward);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await doSave({
        data: {
          id: form.id,
          key: form.key || (form.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 40),
          title: form.title,
          description: form.description,
          amount: Number(form.amount) || 1,
          requirement: form.requirement,
          active: Boolean(form.active),
        },
      });
      setForm(EMPTY);
      await router.invalidate();
    } catch (e) {
      setError(e?.message || "Could not save this reward.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Economy"
        title="Rewards"
        description="Define claimable rewards. Requirements are validated on the server before coins are credited."
      />

      {error && <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">{error}</div>}

      <div className="surface rounded-2xl p-5">
        <h2 className="font-display text-[14px] font-semibold text-white">{form.id ? "Edit reward" : "New reward"}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Input placeholder="Title" value={form.title} onChange={(e) => set("title", e.target.value)} className="border-white/12 bg-white/[0.03] text-white placeholder:text-white/25" />
          <Input placeholder="Key (auto from title)" value={form.key} onChange={(e) => set("key", e.target.value)} className="border-white/12 bg-white/[0.03] font-mono text-white placeholder:text-white/25" />
          <Input placeholder="Amount" inputMode="numeric" value={form.amount} onChange={(e) => set("amount", e.target.value)} className="border-white/12 bg-white/[0.03] text-white" />
          <select
            value={form.requirement}
            onChange={(e) => set("requirement", e.target.value)}
            className="rounded-xl border border-white/12 bg-[#0b0916] px-3 py-2.5 text-[13px] text-white/85"
          >
            <option value="none">No requirement</option>
            <option value="first_session">First connected session</option>
            <option value="first_command">First command execution</option>
            <option value="three_sessions">Three linked sessions</option>
          </select>
        </div>
        <Textarea
          placeholder="Description shown to members"
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
          rows={2}
          className="mt-3 border-white/12 bg-white/[0.03] text-white placeholder:text-white/25"
        />
        <div className="mt-4 flex items-center justify-between">
          <label className="flex items-center gap-2 text-[12px] text-white/55">
            <Switch checked={Boolean(form.active)} onCheckedChange={(v) => set("active", v)} /> Active
          </label>
          <div className="flex gap-2">
            {form.id && (
              <Button variant="outline" onClick={() => setForm(EMPTY)} className="border-white/12 bg-white/[0.03] text-white/70">
                Cancel
              </Button>
            )}
            <Button onClick={save} disabled={busy || !form.title} className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
              {form.id ? <Save className="mr-1.5 h-3.5 w-3.5" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}
              {form.id ? "Save reward" : "Create reward"}
            </Button>
          </div>
        </div>
      </div>

      {rewards.length === 0 ? (
        <EmptyState icon={Gift} title="No rewards yet" description="Create your first reward above." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {rewards.map((r) => (
            <div key={r.id} className="surface rounded-2xl p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display text-[13.5px] font-semibold text-white">{r.title}</p>
                  <p className="mt-1 font-mono text-[10.5px] text-white/30">{r.key}</p>
                </div>
                <span className="rounded-lg bg-emerald-500/12 px-2 py-1 font-mono text-[11.5px] text-emerald-300">+{fmtNumber(r.amount)}</span>
              </div>
              <p className="mt-2 text-[12px] text-white/45">{r.description || "—"}</p>
              <div className="mt-3 flex items-center justify-between">
                <StatusPill status={r.active ? "active" : "disconnected"} label={r.active ? "active" : "paused"} />
                <Button size="sm" variant="outline" onClick={() => setForm({ ...r, amount: r.amount })} className="border-white/12 bg-white/[0.03] text-white/70">
                  Edit
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="surface rounded-2xl p-5">
        <h2 className="font-display text-[14px] font-semibold text-white">Recent claims</h2>
        {claims.length === 0 ? (
          <p className="mt-2 text-[12.5px] text-white/35">No claims yet.</p>
        ) : (
          <div className="mt-3 divide-y divide-white/6">
            {claims.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-[12px]">
                <div className="min-w-0">
                  <p className="truncate text-white/80">{c.description || c.type}</p>
                  <p className="text-[10.5px] text-white/30">{c.user_id} · {fmtDateTime(c.created_date)}</p>
                </div>
                <span className="font-mono text-emerald-300">+{fmtNumber(c.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}