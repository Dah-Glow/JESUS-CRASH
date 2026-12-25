import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight, CircleDollarSign, Gift, Receipt } from "lucide-react";
import { getWalletData } from "@/lib/fns/user";
import { EmptyState, PageHeader, StatCard } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/_app/wallet")({
  loader: () => getWalletData(),
  component: WalletPage,
});

const TYPE_LABELS = {
  welcome: "Welcome bonus",
  session_reward: "Session reward",
  reward: "Reward",
  referral: "Referral reward",
  admin_adjust: "Admin adjustment",
  spend: "Spend",
};

function WalletPage() {
  const { wallet, transactions } = Route.useLoaderData();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Wallet"
        title="Coin wallet"
        description="Coins are credited by the server only. Your balance can't be edited from the dashboard."
        actions={
          <Button asChild size="sm" className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
            <Link to="/rewards"><Gift className="mr-1.5 h-3.5 w-3.5" /> Earn coins</Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Balance" value={fmtNumber(wallet.balance)} hint="Available coins" icon={CircleDollarSign} tint="violet" />
        <StatCard label="Total earned" value={fmtNumber(wallet.total_earned)} hint="All time" icon={ArrowDownLeft} tint="emerald" />
        <StatCard label="Total spent" value={fmtNumber(wallet.total_spent)} hint="All time" icon={ArrowUpRight} tint="amber" />
      </div>

      <div className="surface overflow-hidden rounded-2xl">
        <div className="flex items-center gap-2 border-b border-white/8 px-5 py-3.5">
          <Receipt className="h-4 w-4 text-white/40" />
          <h2 className="font-display text-[14px] font-semibold text-white">Transaction history</h2>
        </div>
        {transactions.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={Receipt} title="No transactions yet" description="Your welcome bonus appears here as soon as your wallet is created." />
          </div>
        ) : (
          <div className="divide-y divide-white/6">
            {transactions.map((t) => {
              const positive = t.amount >= 0;
              return (
                <div key={t.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] text-white/85">{t.description || TYPE_LABELS[t.type] || t.type}</p>
                    <p className="text-[10.5px] text-white/30">
                      {TYPE_LABELS[t.type] || t.type} · {fmtDateTime(t.created_date)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={cn("font-mono text-[13px] font-medium", positive ? "text-emerald-300" : "text-rose-300")}>
                      {positive ? "+" : ""}
                      {fmtNumber(t.amount)}
                    </p>
                    <p className="text-[10px] text-white/25">bal {fmtNumber(t.balance_after)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}