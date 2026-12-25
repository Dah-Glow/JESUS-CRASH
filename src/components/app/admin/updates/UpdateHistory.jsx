import { Button } from "@/components/ui/button";
import { RotateCcw } from "lucide-react";
import { fmtDateTime } from "@/lib/format";

const ACTION_TONE = {
  install: "bg-emerald-500/12 text-emerald-300 ring-emerald-400/25",
  reject: "bg-white/8 text-white/60 ring-white/15",
  rollback: "bg-amber-500/12 text-amber-300 ring-amber-400/25",
};

export default function UpdateHistory({ history, installed, busyFile, onRollback }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="surface rounded-2xl p-4">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-white/40">Installed commands</p>
        {!installed.length ? (
          <p className="mt-3 text-[12.5px] text-white/40">No downloaded command has been installed yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {installed.map((item) => (
              <li key={item.file} className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.02] px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate font-mono text-[12px] text-white/85">{item.file}</p>
                  <p className="text-[10.5px] text-white/35">
                    @{item.shortSha || "—"} · {item.installedAt ? fmtDateTime(item.installedAt) : "—"}
                    {item.activatable ? " · active" : " · reference only"}
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => onRollback(item.file)} disabled={busyFile === item.file}>
                  <RotateCcw className="h-3.5 w-3.5" /> Rollback
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="surface rounded-2xl p-4">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-white/40">Update history</p>
        {!history.length ? (
          <p className="mt-3 text-[12.5px] text-white/40">No update activity recorded yet.</p>
        ) : (
          <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto scrollbar-thin pr-1">
            {history.map((entry, index) => (
              <li key={`${entry.at}-${entry.file}-${index}`} className="rounded-lg border border-white/8 bg-white/[0.02] px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ring-1 ring-inset ${ACTION_TONE[entry.action] || ACTION_TONE.reject}`}>
                    {entry.action}
                  </span>
                  <span className="truncate font-mono text-[11.5px] text-white/80">{entry.file}</span>
                  {entry.sha ? <span className="font-mono text-[10px] text-white/30">@{String(entry.sha).slice(0, 7)}</span> : null}
                  {entry.activated ? <span className="text-[10px] text-emerald-300/80">activated</span> : null}
                </div>
                <p className="mt-1 text-[10.5px] text-white/35">{entry.at ? fmtDateTime(entry.at) : ""}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}