import { Users } from "lucide-react";
import { EmptyState } from "@/components/app/ui-bits";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS = {
  pending: { label: "Pending", className: "border-amber-400/30 bg-amber-500/10 text-amber-200" },
  qualified: { label: "Qualified", className: "border-cyan-400/30 bg-cyan-500/10 text-cyan-200" },
  rewarded: { label: "Rewarded", className: "border-emerald-400/30 bg-emerald-500/10 text-emerald-200" },
  rejected: { label: "Rejected", className: "border-rose-400/30 bg-rose-500/10 text-rose-200" },
};

export function StatusBadge({ status }) {
  const meta = STATUS[status] || { label: status, className: "border-white/15 bg-white/5 text-white/60" };
  return (
    <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-medium", meta.className)}>
      {meta.label}
    </span>
  );
}

export default function ReferralHistory({ referrals }) {
  if (!referrals.length) {
    return (
      <EmptyState
        icon={Users}
        title="No referrals yet"
        description="Share your link — every friend who joins and connects WhatsApp earns you coins."
      />
    );
  }

  return (
    <div className="divide-y divide-white/6">
      {referrals.map((r) => (
        <div key={r.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="min-w-0">
            <p className="truncate text-[13px] text-white/85">{r.referred_email || "New member"}</p>
            <p className="text-[10.5px] text-white/30">
              Joined {fmtDateTime(r.created_date)}
              {r.rewarded_at ? ` · rewarded ${fmtDateTime(r.rewarded_at)}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-3 sm:shrink-0">
            <StatusBadge status={r.status} />
            <span className="font-mono text-[12px] text-emerald-300">
              {r.status === "rewarded" ? `+${fmtNumber(r.referrer_reward)}` : `~${fmtNumber(r.referrer_reward)}`}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}