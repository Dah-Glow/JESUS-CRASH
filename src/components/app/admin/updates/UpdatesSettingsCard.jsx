import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Loader2, RefreshCw, Save } from "lucide-react";
import { fmtDateTime } from "@/lib/format";

export default function UpdatesSettingsCard({ overview, enabled, intervalHours, notify, onToggle, onInterval, onNotify, onCheck, onSave, busy }) {
  const { settings, repo, branch, checkedAt, counts } = overview;

  return (
    <div className="surface rounded-2xl p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-violet-300/80">Source</p>
          <p className="mt-1 font-mono text-[12.5px] text-white/80">
            {repo || "—"}
            {branch ? <span className="text-white/35"> @{branch}</span> : null}
          </p>
          <p className="mt-1 text-[11.5px] text-white/40">
            Last check: {checkedAt ? fmtDateTime(checkedAt) : "never"}
            {settings?.lastCheckOk === false ? ` · failed: ${settings.lastError || "unknown"}` : ""}
          </p>
        </div>
        <Button size="sm" onClick={onCheck} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Check for updates
        </Button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <p className="text-[10.5px] uppercase tracking-wider text-white/35">New</p>
          <p className="mt-1 font-display text-lg text-emerald-300">{counts.added}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <p className="text-[10.5px] uppercase tracking-wider text-white/35">Modified</p>
          <p className="mt-1 font-display text-lg text-amber-300">{counts.modified}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <p className="text-[10.5px] uppercase tracking-wider text-white/35">Removed</p>
          <p className="mt-1 font-display text-lg text-rose-300">{counts.removed}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-4 border-t border-white/8 pt-4">
        <div className="flex items-center gap-2">
          <Switch id="auto-check" checked={enabled} onCheckedChange={onToggle} />
          <Label htmlFor="auto-check" className="text-[12.5px] text-white/70">Automatic checks</Label>
        </div>
        <div>
          <Label htmlFor="interval" className="text-[11px] text-white/45">Every (hours)</Label>
          <Input
            id="interval"
            type="number"
            min={1}
            max={168}
            value={intervalHours}
            onChange={(e) => onInterval(Number(e.target.value))}
            className="mt-1 h-8 w-24"
          />
        </div>
        <div className="flex items-center gap-2">
          <Switch id="notify" checked={notify} onCheckedChange={onNotify} />
          <Label htmlFor="notify" className="text-[12.5px] text-white/70">Notify me in WhatsApp</Label>
        </div>
        <Button size="sm" variant="outline" onClick={onSave} disabled={busy}>
          <Save className="h-3.5 w-3.5" /> Save schedule
        </Button>
      </div>
    </div>
  );
}