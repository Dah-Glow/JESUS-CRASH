import { createFileRoute } from "@tanstack/react-router";
import { Activity, AlertTriangle, RefreshCw, Smartphone } from "lucide-react";
import { adminOverview, adminSessions } from "@/lib/fns/admin";
import { PageHeader, StatCard, StatusPill } from "@/components/app/ui-bits";
import { fmtDateTime, fmtNumber, fmtUptime } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/monitoring")({
  loader: async () => {
    const [overview, sessions] = await Promise.all([adminOverview(), adminSessions()]);
    return { overview, sessions: sessions.sessions };
  },
  component: AdminMonitoring,
});

function AdminMonitoring() {
  const { overview, sessions } = Route.useLoaderData();
  const failing = sessions.filter((s) => s.status === "failed" || s.status === "reconnecting");
  const healthy = sessions.filter((s) => s.health === "good").length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operations"
        title="Backend monitoring"
        description="Service uptime, socket count, reconnection pressure and the sessions that need attention."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Uptime" value={fmtUptime(overview.backend.uptimeSeconds)} hint="Since last restart" icon={Activity} tint="emerald" />
        <StatCard label="Active sockets" value={fmtNumber(overview.backend.sessions ?? overview.connected)} hint="Live Baileys connections" icon={Smartphone} tint="cyan" />
        <StatCard label="Reconnects" value={fmtNumber(overview.backend.reconnects ?? 0)} hint="Since start" icon={RefreshCw} tint="amber" />
        <StatCard label="Errors" value={fmtNumber(overview.backend.errors ?? 0)} hint="Backend error counter" icon={AlertTriangle} tint="magenta" />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="surface rounded-2xl p-4">
          <p className="text-[10.5px] uppercase tracking-wider text-white/35">Healthy sessions</p>
          <p className="mt-1.5 font-display text-lg text-white">{healthy}/{sessions.length}</p>
        </div>
        <div className="surface rounded-2xl p-4">
          <p className="text-[10.5px] uppercase tracking-wider text-white/35">Needs attention</p>
          <p className="mt-1.5 font-display text-lg text-white">{failing.length}</p>
        </div>
        <div className="surface rounded-2xl p-4">
          <p className="text-[10.5px] uppercase tracking-wider text-white/35">Failed executions</p>
          <p className="mt-1.5 font-display text-lg text-white">{fmtNumber(overview.failed)}</p>
        </div>
      </div>

      <div className="surface overflow-hidden rounded-2xl">
        <div className="border-b border-white/8 px-5 py-3.5">
          <h2 className="font-display text-[14px] font-semibold text-white">Sessions requiring attention</h2>
        </div>
        {failing.length === 0 ? (
          <p className="px-5 py-6 text-[12.5px] text-white/35">Every session is stable right now.</p>
        ) : (
          <div className="divide-y divide-white/6">
            {failing.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-[12.5px] text-white/85">{s.name}</p>
                  <p className="text-[10.5px] text-white/30">
                    {s.owner_email} · {s.last_error || "no error detail"} · {fmtDateTime(s.last_seen_at)}
                  </p>
                </div>
                <StatusPill status={s.status} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="surface overflow-hidden rounded-2xl">
        <div className="border-b border-white/8 px-5 py-3.5">
          <h2 className="font-display text-[14px] font-semibold text-white">All sessions</h2>
        </div>
        <div className="divide-y divide-white/6">
          {sessions.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-[12px] text-white/80">{s.name} <span className="text-white/25">· {s.owner_email}</span></p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <StatusPill status={s.health} label={s.health} />
                <StatusPill status={s.status} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}