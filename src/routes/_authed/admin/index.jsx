import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  CircleDollarSign,
  MessageSquareCode,
  RefreshCw,
  Server,
  Smartphone,
  Users,
} from "lucide-react";
import { adminOverview } from "@/lib/fns/admin";
import { PageHeader, StatCard, StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { useRouter } from "@tanstack/react-router";
import { fmtDateTime, fmtNumber, fmtUptime } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/")({
  loader: () => adminOverview(),
  component: AdminOverview,
});

function AdminOverview() {
  const data = Route.useLoaderData();
  const router = useRouter();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operator"
        title="Platform overview"
        description="Live health of the whole platform: users, sessions, coins and the WhatsApp backend."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.invalidate()}
            className="border-white/12 bg-white/[0.03] text-white/70 hover:text-white"
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Members" value={fmtNumber(data.users)} hint="Registered profiles" icon={Users} tint="violet" />
        <StatCard label="Sessions" value={`${data.connected}/${data.sessions}`} hint="Connected / total" icon={Smartphone} tint="cyan" />
        <StatCard label="Executions" value={fmtNumber(data.executions)} hint={`${data.failed} failed`} icon={MessageSquareCode} tint="magenta" />
        <StatCard label="Coins in circulation" value={fmtNumber(data.coins)} hint="All wallets" icon={CircleDollarSign} tint="emerald" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="surface rounded-2xl p-5 lg:col-span-2">
          <h2 className="font-display text-[14px] font-semibold text-white">Backend service</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[
              ["Status", data.backend.online ? "online" : data.backend.configured ? "unreachable" : "not configured"],
              ["Response", data.backend.latency ? `${data.backend.latency} ms` : "—"],
              ["Uptime", fmtUptime(data.backend.uptimeSeconds)],
              ["Active sockets", data.backend.sessions ?? "—"],
              ["Reconnects", data.backend.reconnects ?? "—"],
              ["Version", data.backend.version || "—"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-white/8 bg-white/[0.02] p-3">
                <p className="text-[10px] uppercase tracking-wider text-white/30">{label}</p>
                <p className="mt-1 text-[13px] text-white/85">{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline" className="border-white/12 bg-white/[0.03] text-white/70">
              <Link to="/admin/health"><Server className="mr-1.5 h-3.5 w-3.5" /> API health</Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="border-white/12 bg-white/[0.03] text-white/70">
              <Link to="/admin/monitoring"><Activity className="mr-1.5 h-3.5 w-3.5" /> Monitoring</Link>
            </Button>
          </div>
        </div>

        <div className="surface rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[14px] font-semibold text-white">Latest activity</h2>
            <Link to="/admin/logs" className="text-[11.5px] text-cyan-300 hover:text-cyan-200">All</Link>
          </div>
          {data.logs.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-white/35">No activity logged yet.</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {data.logs.map((l) => (
                <div key={l.id}>
                  <p className="text-[12px] text-white/80">{l.action}</p>
                  <p className="truncate text-[10.5px] text-white/30">
                    {l.actor_email || l.user_id} · {fmtDateTime(l.created_date)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { to: "/admin/users", label: "Manage users", hint: "Roles & suspension" },
          { to: "/admin/sessions", label: "Inspect sessions", hint: "All linked numbers" },
          { to: "/admin/commands", label: "Command center", hint: `${data.commands} enabled` },
          { to: "/admin/menu", label: "Menu management", hint: "Publish versions" },
        ].map((q) => (
          <Link key={q.to} to={q.to} className="surface surface-hover rounded-2xl p-4">
            <p className="text-[13px] font-medium text-white">{q.label}</p>
            <p className="text-[11px] text-white/35">{q.hint}</p>
          </Link>
        ))}
      </div>

      <div className="flex items-center gap-2 text-[11px] text-white/25">
        <StatusPill status={data.backend.online ? "connected" : "failed"} label="backend" />
        <span>Operator console — every action here is logged.</span>
      </div>
    </div>
  );
}