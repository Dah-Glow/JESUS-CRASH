import { Button } from "@/components/ui/button";
import { Check, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";

const STATUS_TONE = {
  added: "bg-emerald-500/12 text-emerald-300 ring-emerald-400/25",
  modified: "bg-amber-500/12 text-amber-300 ring-amber-400/25",
  removed: "bg-rose-500/12 text-rose-300 ring-rose-400/25",
};

const RISK_TONE = {
  clean: "bg-emerald-500/12 text-emerald-300 ring-emerald-400/25",
  review: "bg-amber-500/12 text-amber-300 ring-amber-400/25",
  blocked: "bg-rose-500/12 text-rose-300 ring-rose-400/25",
};

function Badge({ tone, children }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ring-1 ring-inset", tone)}>
      {children}
    </span>
  );
}

function UpdateRow({ change, busy, onInstall, onReject }) {
  const analysis = change.analysis || {};
  const blocked = analysis.riskLevel === "blocked" || analysis.syntaxOk === false;
  const removable = change.status === "removed";

  return (
    <div className="rounded-xl border border-white/8 bg-white/[0.02] p-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-mono text-[12.5px] text-white">{change.file}</span>
            <Badge tone={STATUS_TONE[change.status]}>{change.status}</Badge>
            {change.shortSha ? <span className="font-mono text-[10.5px] text-white/30">@{change.shortSha}</span> : null}
            {!removable && analysis.riskLevel ? <Badge tone={RISK_TONE[analysis.riskLevel]}>security: {analysis.riskLevel}</Badge> : null}
            {!removable && analysis.activatable ? <Badge tone={RISK_TONE.clean}>ready</Badge> : null}
          </div>
          {!removable && analysis.summary ? <p className="mt-1 text-[12px] leading-relaxed text-white/55">{analysis.summary}</p> : null}
          {!removable && analysis.compatibility ? <p className="mt-1 text-[11px] text-white/35">{analysis.compatibility}</p> : null}
          {!removable && analysis.syntaxOk === false && analysis.syntaxError ? (
            <p className="mt-1 font-mono text-[10.5px] leading-relaxed text-rose-300/80">{analysis.syntaxError}</p>
          ) : null}
          {!removable && analysis.findings?.length ? (
            <ul className="mt-1.5 space-y-0.5">
              {analysis.findings.map((finding) => (
                <li key={`${finding.label}-${finding.line}`} className={cn("text-[10.5px]", finding.level === "blocked" ? "text-rose-300/80" : "text-amber-300/70")}>
                  line {finding.line}: {finding.label}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="flex shrink-0 gap-2">
          {!removable ? (
            <Button size="sm" onClick={() => onInstall(change.file)} disabled={busy || blocked}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Install
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => onReject(change.file)} disabled={busy}>
            <X className="h-3.5 w-3.5" /> {removable ? "Dismiss" : "Reject"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function UpdateList({ changes, busyFile, onInstall, onReject }) {
  if (!changes.length) {
    return (
      <div className="surface rounded-2xl p-6 text-center">
        <p className="text-[13px] text-white/50">Nothing pending. Run a check to look for new commands.</p>
      </div>
    );
  }

  const groups = [
    { key: "added", label: "New commands" },
    { key: "modified", label: "Modified commands" },
    { key: "removed", label: "Removed commands" },
  ];

  return (
    <div className="space-y-4">
      {groups.map((group) => {
        const rows = changes.filter((change) => change.status === group.key);
        if (!rows.length) return null;
        return (
          <div key={group.key}>
            <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-white/40">
              {group.label} · {rows.length}
            </p>
            <div className="space-y-2">
              {rows.map((change) => (
                <UpdateRow
                  key={change.file}
                  change={change}
                  busy={busyFile === change.file}
                  onInstall={onInstall}
                  onReject={onReject}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}