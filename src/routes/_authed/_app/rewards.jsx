import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Check, Coins, Gift, Loader2 } from "lucide-react";
import { claimReward, getWalletData } from "@/lib/fns/user";
import { EmptyState, PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { fmtNumber } from "@/lib/format";

export const Route = createFileRoute("/_authed/_app/rewards")({
  loader: () => getWalletData(),
  component: RewardsPage,
});

const REQUIREMENTS = {
  none: "Available now",
  first_session: "Connect a WhatsApp session",
  first_command: "Run at least one command",
  three_sessions: "Link three sessions",
};

function RewardsPage() {
  const { wallet, rewards, claimedKeys } = Route.useLoaderData();
  const router = useRouter();
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const doClaim = useServerFn(claimReward);

  const claim = async (key) => {
    setBusy(key);
    setError("");
    setMessage("");
    try {
      await doClaim({ data: { rewardKey: key } });
      setMessage("Reward claimed — coins added to your wallet.");
      await router.invalidate();
    } catch (e) {
      setError(e?.message || "Could not claim this reward.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Rewards"
        title="Earn coins"
        description="Server-validated rewards. Each reward can be claimed once per account."
        actions={
          <span className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-white/60">
            Balance <span className="ml-1 font-display font-semibold text-white">{fmtNumber(wallet.balance)}</span>
          </span>
        }
      />

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
        </div>
      )}
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200">
          <Check className="h-3.5 w-3.5" /> {message}
        </div>
      )}

      {rewards.length === 0 ? (
        <EmptyState icon={Gift} title="No rewards published" description="The platform owner hasn't published any rewards yet." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {rewards.map((r) => {
            const claimed = claimedKeys.includes(`reward:${r.key}:${wallet.user_id}`);
            return (
              <div key={r.id} className="surface rounded-2xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-violet-500/25 to-cyan-400/10 text-violet-200">
                        <Coins className="h-4 w-4" />
                      </span>
                      <p className="font-display text-[14px] font-semibold text-white">{r.title}</p>
                    </div>
                    <p className="mt-2 text-[12px] leading-relaxed text-white/45">{r.description}</p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-emerald-500/12 px-2 py-1 font-mono text-[12px] text-emerald-300">
                    +{fmtNumber(r.amount)}
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2">
                  <StatusPill status={claimed ? "success" : "info"} label={claimed ? "claimed" : REQUIREMENTS[r.requirement] || "available"} />
                  <Button
                    size="sm"
                    disabled={claimed || busy === r.key}
                    onClick={() => claim(r.key)}
                    className={claimed ? "bg-white/8 text-white/40" : "bg-gradient-to-r from-violet-600 to-cyan-500 text-white"}
                  >
                    {busy === r.key && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                    {claimed ? "Claimed" : "Claim"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}