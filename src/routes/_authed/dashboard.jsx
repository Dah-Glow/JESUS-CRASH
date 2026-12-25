import { Link, createFileRoute } from "@tanstack/react-router";
import { Coins, QrCode, Sparkles, Terminal } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { StatusPill } from "@/components/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/lib/AuthContext";
import { getOverview } from "@/lib/fns/dashboard";

export const Route = createFileRoute("/_authed/dashboard")({
  ssr: false,
  loader: () => getOverview(),
  head: () => ({ meta: [{ title: "Overview · Jesus Crash V2" }] }),
  component: OverviewPage,
});

function OverviewPage() {
  const data = Route.useLoaderData();
  const { user } = useAuth();
  const firstName = (user?.full_name || "").split(" ")[0];
  const primary = data.primary;

  return (
    <div className="animate-fade-up space-y-6">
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
        <StatCard
          label="Coin balance"
          value={data.wallet?.balance ?? 0}
          icon={Coins}
          tone="grape"
          hint={`${data.wallet?.total_earned ?? 0} earned in total`}
        />
        <StatCard
          label="WhatsApp status"
          value={primary ? primary.status : "Not linked"}
          icon={QrCode}
          tone="aqua"
          hint={primary?.phone_number || "No session yet"}
        />
        <StatCard
          label="Commands run"
          value={data.totalCommands}
          icon={Terminal}
          tone="magenta"
          hint={`${data.customCount} custom commands`}
        />
        <StatCard
          label="Connected sessions"
          value={data.connectedCount}
          icon={Sparkles}
          tone="azure"
          hint={`${data.sessionCount} session${data.sessionCount === 1 ? "" : "s"} total`}
        />
      </div>

      {data.unavailable && (
        <p className="rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning">
          Live numbers are briefly unavailable — refresh in a minute to see your latest balance and sessions.
        </p>
      )}

      <Card className="surface">
        <CardContent className="space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-lg font-semibold">Your WhatsApp session</h2>
              <p className="text-sm text-muted-foreground">
                {primary
                  ? `${primary.phone_number} · ${primary.device_name || "Linked device"}`
                  : "No number linked yet — generate a pairing code to start."}
              </p>
            </div>
            {primary && <StatusPill status={primary.status} />}
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link to="/sessions">My sessions</Link>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/commands">Manage commands</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="surface">
        <CardContent className="space-y-3 p-6">
          <h2 className="font-heading text-lg font-semibold">Recent activity</h2>
          {data.recentActivity?.length ? (
            <ul className="divide-y divide-border/60">
              {data.recentActivity.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="text-foreground">{row.description || row.action}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(row.created_date).toLocaleString("en-US", { timeZone: "UTC" })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing logged yet. Actions you take will appear here.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}