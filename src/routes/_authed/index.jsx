import { Link, createFileRoute } from "@tanstack/react-router";
import { Coins, QrCode, Sparkles, Terminal } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";

export const Route = createFileRoute("/_authed/")({
  head: () => ({ meta: [{ title: "Overview · Jesus Crash V2" }] }),
  component: OverviewPage,
});

function OverviewPage() {
  const { user } = useAuth();
  const firstName = (user?.full_name || "").split(" ")[0];

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Control center"
        title={`Welcome${firstName ? `, ${firstName}` : ""}`}
        description="Your WhatsApp automation workspace — connect a number, tune commands, and track every coin."
        actions={
          <Button asChild className="btn-gradient h-10 gap-2 border-0">
            <Link to="/connect">
              <QrCode className="h-4 w-4" /> Connect WhatsApp
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Coin balance" value="—" icon={Coins} tone="grape" hint="Loading wallet" loading />
        <StatCard label="WhatsApp status" value="—" icon={QrCode} tone="aqua" hint="No session yet" loading />
        <StatCard label="Commands run" value="—" icon={Terminal} tone="magenta" hint="All time" loading />
        <StatCard label="Bot uptime" value="—" icon={Sparkles} tone="azure" hint="Last 24 hours" loading />
      </div>
    </div>
  );
}