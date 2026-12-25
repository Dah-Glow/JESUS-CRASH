import { useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Coins, Flag, Gift, Search, Users } from "lucide-react";
import { adminReferralOverview, adminReviewReferral } from "@/lib/fns/admin-referrals";
import { PageHeader, StatCard } from "@/components/app/ui-bits";
import ReferralSettingsForm from "@/components/app/admin/referrals/ReferralSettingsForm";
import ReferralTable from "@/components/app/admin/referrals/ReferralTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmtNumber } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/referrals")({
  validateSearch: (search) => ({ status: search.status || "all", q: search.q || "" }),
  loaderDeps: ({ search }) => ({ status: search.status, q: search.q }),
  loader: ({ deps }) => adminReferralOverview({ data: deps }),
  component: AdminReferralsPage,
});

const STATUSES = ["all", "pending", "qualified", "rewarded", "rejected"];

function AdminReferralsPage() {
  const { settings, referrals, transactions, stats } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const review = useServerFn(adminReviewReferral);
  const [term, setTerm] = useState(search.q || "");
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const update = (next) => navigate({ to: "/admin/referrals", search: { ...search, ...next } });

  const onAction = async (referral, action) => {
    setBusyId(referral.id);
    setError("");
    try {
      await review({ data: { id: referral.id, action } });
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "Action failed.");
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Growth"
        title="Referral management"
        description="Configure the program, review referrals and audit every reward paid from the coin wallet."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Referrals" value={fmtNumber(stats.total)} hint={`${stats.rewarded} rewarded`} icon={Users} tint="violet" />
        <StatCard label="Awaiting" value={fmtNumber(stats.pending + stats.qualified)} hint="Pending or qualified" icon={Gift} tint="amber" />
        <StatCard label="Coins issued" value={fmtNumber(stats.coinsIssued)} hint="All referral transactions" icon={Coins} tint="emerald" />
        <StatCard label="Flagged" value={fmtNumber(stats.suspicious)} hint="Possible abuse" icon={Flag} tint="amber" />
      </div>

      <ReferralSettingsForm settings={settings} />

      <div className="surface overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-2 border-b border-white/8 p-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
          <h2 className="font-display text-[14px] font-semibold text-white">All referrals</h2>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                update({ q: term.trim() });
              }}
            >
              <Input
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Search email or code"
                className="h-9 w-full border-white/10 bg-black/30 sm:w-56"
              />
              <Button type="submit" size="sm" variant="outline" className="h-9 border-white/15 text-white/70">
                <Search className="h-3.5 w-3.5" />
              </Button>
            </form>
            <div className="flex gap-1 overflow-x-auto">
              {STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => update({ status })}
                  className={
                    search.status === status
                      ? "shrink-0 rounded-lg border border-violet-400/40 bg-violet-500/15 px-2.5 py-1.5 text-[11px] capitalize text-white"
                      : "shrink-0 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] capitalize text-white/45"
                  }
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && <p className="px-5 py-2 text-[12px] text-rose-300">{error}</p>}
        <ReferralTable referrals={referrals} busyId={busyId} onAction={onAction} />
      </div>

      <div className="surface overflow-hidden rounded-2xl">
        <div className="border-b border-white/8 px-4 py-3.5 sm:px-5">
          <h2 className="font-display text-[14px] font-semibold text-white">Referral wallet transactions</h2>
        </div>
        {transactions.length === 0 ? (
          <p className="px-5 py-6 text-[12.5px] text-white/35">No referral rewards have been paid yet.</p>
        ) : (
          <div className="divide-y divide-white/6">
            {transactions.slice(0, 25).map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] text-white/80">{t.description || "Referral reward"}</p>
                  <p className="truncate text-[10.5px] text-white/30">{t.reference}</p>
                </div>
                <span className="shrink-0 font-mono text-[12px] text-emerald-300">+{fmtNumber(t.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}