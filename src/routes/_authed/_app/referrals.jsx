import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleDollarSign, Clock, Coins, Gift, Info, Users } from "lucide-react";
import { getReferralDashboard } from "@/lib/fns/referral";
import { EmptyState, PageHeader, StatCard } from "@/components/app/ui-bits";
import ReferralLinkCard from "@/components/app/referrals/ReferralLinkCard";
import ReferralHistory from "@/components/app/referrals/ReferralHistory";
import { Button } from "@/components/ui/button";
import { fmtNumber } from "@/lib/format";

export const Route = createFileRoute("/_authed/_app/referrals")({
  loader: () => getReferralDashboard(),
  component: ReferralsPage,
});

function ReferralsPage() {
  const { code, clicks, settings, stats, referrals, myReferral, wallet } = Route.useLoaderData();

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Community"
        title="Referrals"
        description="Invite friends to the bot community and earn coins when they connect WhatsApp."
        actions={
          <Button asChild size="sm" variant="outline" className="w-full border-white/15 bg-white/[0.03] text-white/80 sm:w-auto">
            <Link to="/wallet"><CircleDollarSign className="mr-1.5 h-3.5 w-3.5" /> {fmtNumber(wallet.balance)} coins</Link>
          </Button>
        }
      />

      {!settings.enabled && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4 text-[12.5px] text-amber-100">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>The referral program is paused right now. Your existing referrals stay recorded and will be rewarded when it reopens.</p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Invitations" value={fmtNumber(stats.total)} hint="People who joined with your code" icon={Users} tint="violet" />
        <StatCard label="Successful" value={fmtNumber(stats.successful)} hint="Rewarded referrals" icon={Gift} tint="emerald" />
        <StatCard label="Pending" value={fmtNumber(stats.pending)} hint="Waiting for first WhatsApp connection" icon={Clock} tint="amber" />
        <StatCard label="Coins earned" value={fmtNumber(stats.coins)} hint={`+${fmtNumber(settings.referrer_reward)} per referral`} icon={Coins} tint="violet" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ReferralLinkCard code={code} clicks={clicks} />
        </div>

        <div className="surface rounded-2xl p-4 sm:p-5">
          <h2 className="font-display text-[14px] font-semibold text-white">How it works</h2>
          <ol className="mt-3 space-y-3 text-[12.5px] leading-relaxed text-white/55">
            <li><span className="text-white/85">1.</span> Share your link or code with a friend.</li>
            <li><span className="text-white/85">2.</span> They create an account — the code is applied automatically.</li>
            <li><span className="text-white/85">3.</span> Once they connect at least {settings.min_sessions} WhatsApp session{settings.min_sessions > 1 ? "s" : ""}, the referral qualifies.</li>
            <li><span className="text-white/85">4.</span> You earn <span className="text-emerald-300">{fmtNumber(settings.referrer_reward)} coins</span> and they get a <span className="text-emerald-300">{fmtNumber(settings.referred_bonus)} coin</span> welcome bonus.</li>
          </ol>
          {settings.manual_review && (
            <p className="mt-3 rounded-xl border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-100">
              Rewards are reviewed by an admin before they are credited.
            </p>
          )}
        </div>
      </div>

      {myReferral && (
        <div className="surface rounded-2xl p-4 sm:p-5">
          <h2 className="font-display text-[14px] font-semibold text-white">Your invite bonus</h2>
          <p className="mt-1.5 text-[12.5px] text-white/50">
            {myReferral.status === "rewarded"
              ? `You received ${fmtNumber(myReferral.referred_bonus)} coins for joining with a referral code.`
              : myReferral.status === "rejected"
                ? "The referral on your account was reviewed and not approved."
                : `Connect ${settings.min_sessions} WhatsApp session${settings.min_sessions > 1 ? "s" : ""} to unlock your ${fmtNumber(myReferral.referred_bonus)} coin welcome bonus.`}
          </p>
        </div>
      )}

      <div className="surface overflow-hidden rounded-2xl">
        <div className="flex items-center gap-2 border-b border-white/8 px-4 py-3.5 sm:px-5">
          <Users className="h-4 w-4 text-white/40" />
          <h2 className="font-display text-[14px] font-semibold text-white">Referral history</h2>
        </div>
        <ReferralHistory referrals={referrals} />
      </div>
    </div>
  );
}