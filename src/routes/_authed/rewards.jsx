import { useState } from "react";
import { createFileRoute, useRouter, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Gift, Loader2, Smartphone, Sparkles, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { applyReferralCode } from "@/lib/fns/account";
import { getWalletPage } from "@/lib/fns/wallet";

export const Route = createFileRoute("/_authed/rewards")({
  ssr: false,
  loader: () => getWalletPage(),
  head: () => ({ meta: [{ title: "Rewards" }] }),
  component: RewardsPage,
});

function RewardsPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const applyCode = useServerFn(applyReferralCode);
  const rewards = data.rewards || {};

  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const tiers = [
    { key: "signup_bonus", label: "Welcome bonus", amount: rewards.signup_bonus, icon: Sparkles, hint: "Credited when your account was created" },
    { key: "session_reward", label: "Session reward", amount: rewards.session_reward, icon: Smartphone, hint: "Once per verified WhatsApp session" },
    { key: "daily_reward", label: "Daily reward", amount: rewards.daily_reward, icon: Gift, hint: "Claim once every 24 hours" },
    { key: "referral_reward", label: "Referral reward", amount: rewards.referral_reward, icon: UserPlus, hint: "When someone joins with your code" },
  ];

  async function handleApply(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await applyCode({ data: { code: code.trim().toUpperCase() } });
      if (result?.ok === false) setError(result.message || "That code could not be applied.");
      else toast.success("Referral code applied");
      setCode("");
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "That code could not be applied.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rewards"
        description="How you earn coins, and everything you have claimed so far."
        eyebrow="Account"
        actions={
          <Button asChild variant="outline">
            <Link to="/wallet">Open wallet</Link>
          </Button>
        }
      />

      {error && (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiers.map((tier) => {
          const Icon = tier.icon;
          return (
            <Card key={tier.key} className="surface surface-hover">
              <CardContent className="space-y-2 p-5">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-grape/15 text-grape">
                  <Icon className="h-5 w-5" />
                </span>
                <p className="font-heading text-sm font-semibold">{tier.label}</p>
                <p className="text-2xl font-heading font-bold gradient-text">+{tier.amount ?? 0}</p>
                <p className="text-xs text-muted-foreground">{tier.hint}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Card className="surface">
          <CardContent className="space-y-4 p-6">
            <p className="font-heading text-sm font-semibold">Have a referral code?</p>
            <form onSubmit={handleApply} className="flex gap-2">
              <Input
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                placeholder="ABC123"
                className="font-mono"
              />
              <Button type="submit" className="btn-gradient" disabled={busy || code.trim().length < 4}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                Apply
              </Button>
            </form>
            <p className="text-xs text-muted-foreground">A code can only be applied once, and only before your first session.</p>
            <div className="rounded-lg border border-border/70 bg-background/40 px-3 py-2">
              <p className="text-xs text-muted-foreground">Your code</p>
              <p className="font-mono text-sm">{data.referral?.code || "—"}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="surface">
          <CardContent className="p-0">
            <div className="border-b border-border/60 p-5">
              <p className="font-heading text-sm font-semibold">Reward history</p>
            </div>
            {data.claims?.length ? (
              <div className="divide-y divide-border/60">
                {data.claims.map((claim) => (
                  <div key={claim.id} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="text-sm capitalize">{String(claim.reward_type).replace(/_/g, " ")}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(claim.created_date).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">+{claim.amount}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6">
                <EmptyState icon={Gift} title="No rewards claimed yet" description="Link a session or claim your daily reward to start." />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}