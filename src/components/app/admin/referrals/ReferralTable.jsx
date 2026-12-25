import { Check, Flag, X } from "lucide-react";
import { StatusBadge } from "@/components/app/referrals/ReferralHistory";
import { EmptyState } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

function Actions({ referral, busy, onAction }) {
  const done = referral.status === "rewarded" || referral.status === "rejected";
  return (
    <div className="flex flex-wrap gap-1.5">
      <Button
        type="button"
        size="sm"
        disabled={busy || done}
        onClick={() => onAction(referral, "approve")}
        className="h-8 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
      >
        <Check className="mr-1 h-3.5 w-3.5" /> Approve
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy || done}
        onClick={() => onAction(referral, "reject")}
        className="h-8 border-rose-400/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
      >
        <X className="mr-1 h-3.5 w-3.5" /> Reject
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => onAction(referral, "flag")}
        className={cn(
          "h-8 border-white/15 text-white/60 hover:bg-white/5",
          referral.risk === "flagged" && "border-amber-400/40 text-amber-200",
        )}
      >
        <Flag className="mr-1 h-3.5 w-3.5" /> {referral.risk === "flagged" ? "Flagged" : "Flag"}
      </Button>
    </div>
  );
}

export default function ReferralTable({ referrals, busyId, onAction }) {
  if (!referrals.length) {
    return (
      <div className="p-5">
        <EmptyState icon={Flag} title="No referrals found" description="Try a different filter or search term." />
      </div>
    );
  }

  return (
    <>
      {/* Mobile cards */}
      <div className="divide-y divide-white/6 lg:hidden">
        {referrals.map((r) => (
          <div key={r.id} className="space-y-2 px-4 py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[12.5px] text-white/85">{r.referrer_email || r.referrer_user_id}</p>
                <p className="truncate text-[10.5px] text-white/35">invited {r.referred_email || r.referred_user_id}</p>
              </div>
              <StatusBadge status={r.status} />
            </div>
            <p className="text-[10.5px] text-white/30">
              {fmtDateTime(r.created_date)} · {fmtNumber(r.referrer_reward)} / {fmtNumber(r.referred_bonus)} coins
            </p>
            <Actions referral={r} busy={busyId === r.id} onAction={onAction} />
          </div>
        ))}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full text-left text-[12.5px]">
          <thead>
            <tr className="border-b border-white/8 text-[10.5px] uppercase tracking-wider text-white/35">
              <th className="px-5 py-2.5 font-medium">Referrer</th>
              <th className="px-5 py-2.5 font-medium">Invited user</th>
              <th className="px-5 py-2.5 font-medium">Status</th>
              <th className="px-5 py-2.5 font-medium">Rewards</th>
              <th className="px-5 py-2.5 font-medium">Created</th>
              <th className="px-5 py-2.5 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {referrals.map((r) => (
              <tr key={r.id} className="text-white/70">
                <td className="px-5 py-3">
                  <p className="max-w-[180px] truncate">{r.referrer_email || r.referrer_user_id}</p>
                  <p className="font-mono text-[10px] text-white/30">{r.referrer_code}</p>
                </td>
                <td className="max-w-[180px] truncate px-5 py-3">{r.referred_email || r.referred_user_id}</td>
                <td className="px-5 py-3">
                  <StatusBadge status={r.status} />
                  {r.risk === "flagged" && <span className="ml-1.5 text-[10px] text-amber-300">flagged</span>}
                </td>
                <td className="whitespace-nowrap px-5 py-3 font-mono text-[11.5px]">
                  {fmtNumber(r.referrer_reward)} / {fmtNumber(r.referred_bonus)}
                </td>
                <td className="whitespace-nowrap px-5 py-3 text-[11px] text-white/40">{fmtDateTime(r.created_date)}</td>
                <td className="px-5 py-3">
                  <Actions referral={r} busy={busyId === r.id} onAction={onAction} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}