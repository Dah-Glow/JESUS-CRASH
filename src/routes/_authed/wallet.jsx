import { useState } from "react";
import { createFileRoute, useRouter, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Copy, Gift, Loader2, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { EmptyState } from "@/components/common/EmptyState";
import { claimDailyReward, getWalletPage } from "@/lib/fns/wallet";

export const Route = createFileRoute("/_authed/wallet")({
  ssr: false,
  loader: () => getWalletPage(),
  head: () => ({ meta: [{ title: "Coin Wallet" }] }),
  component: WalletPage,
});

const TYPE_TONE = {
  signup_bonus: "default",
  session_reward: "default",
  daily_reward: "secondary",
  referral_reward: "secondary",
  admin_credit: "default",
  admin_debit: "destructive",
  spend: "outline",
};

function WalletPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const claim = useServerFn(claimDailyReward);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const wallet = data.wallet || {};

  async function handleClaim() {
    setBusy(true);
    setError("");
    try {
      const result = await claim({ data: {} });
      if (result?.ok === false) setError(result.message || "The daily reward is not available yet.");
      else toast.success("Daily reward claimed");
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "Could not claim the daily reward.");
    } finally {
      setBusy(false);
    }
  }

  async function copyReferral() {
    if (!data.referral?.code) return;
    try {
      await navigator.clipboard.writeText(data.referral.code);
      toast.success("Referral code copied");
    } catch {
      toast.error("Copy failed — select the code manually.");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Coin Wallet"
        description="Your balance, every transaction, and the rewards you have claimed."
        eyebrow="Account"
        actions={
          <Button asChild variant="outline">
            <Link to="/rewards">
              <Gift className="h-4 w-4" />
              Rewards
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Balance" value={wallet.balance ?? 0} tone="grape" hint="Coins available" icon={Wallet} />
        <StatCard label="Total earned" value={wallet.total_earned ?? 0} tone="aqua" icon={TrendingUp} />
        <StatCard label="Total spent" value={wallet.total_spent ?? 0} tone="magenta" icon={TrendingDown} />
        <StatCard label="Daily streak" value={`${wallet.daily_streak ?? 0} days`} tone="azure" icon={Gift} />
      </div>

      {error && (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Card className="surface">
          <CardContent className="p-0">
            <div className="border-b border-border/60 p-5">
              <p className="font-heading text-sm font-semibold">Transaction history</p>
            </div>
            {data.transactions?.length ? (
              <div className="divide-y divide-border/60">
                {data.transactions.map((row) => (
                  <div key={row.id} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="truncate text-sm">{row.description || row.type}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(row.created_date).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant={TYPE_TONE[row.type] ?? "outline"} className="capitalize">
                        {String(row.type).replace(/_/g, " ")}
                      </Badge>
                      <span className={row.amount >= 0 ? "text-sm font-semibold text-success" : "text-sm font-semibold text-destructive"}>
                        {row.amount >= 0 ? "+" : ""}
                        {row.amount}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6">
                <EmptyState icon={Wallet} title="No transactions yet" description="Coins you earn or spend will show up here." />
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card className="surface">
            <CardContent className="space-y-3 p-6">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Gift className="h-4 w-4 text-magenta" />
                Daily reward
              </div>
              <p className="text-3xl font-heading font-bold gradient-text">+{data.rewards?.daily_reward ?? 10}</p>
              <p className="text-sm text-muted-foreground">
                {data.claimedToday ? "You already claimed today. Come back tomorrow." : "Claim once every 24 hours."}
              </p>
              <Button className="btn-gradient w-full" onClick={handleClaim} disabled={busy || data.claimedToday}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gift className="h-4 w-4" />}
                {data.claimedToday ? "Claimed today" : "Claim daily reward"}
              </Button>
            </CardContent>
          </Card>

          <Card className="surface">
            <CardContent className="space-y-3 p-6">
              <p className="text-sm font-semibold">Refer a friend</p>
              <p className="text-sm text-muted-foreground">
                Share your code. You earn {data.rewards?.referral_reward ?? 100} coins when someone joins with it.
              </p>
              <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-background/50 px-3 py-2">
                <span className="flex-1 font-mono text-sm">{data.referral?.code || "—"}</span>
                <Button size="icon" variant="ghost" onClick={copyReferral} disabled={!data.referral?.code} aria-label="Copy referral code">
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{data.referral?.referredCount ?? 0} people joined with your code</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}