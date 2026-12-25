import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Clock, Server, XCircle } from "lucide-react";
import { adminSystem } from "@/lib/fns/admin";
import { PageHeader, StatusPill } from "@/components/app/ui-bits";
import { fmtUptime } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/health")({
  loader: () => adminSystem(),
  component: AdminHealth,
});

function AdminHealth() {
  const { health, stats } = Route.useLoaderData();

  const checks = [
    {
      name: "WhatsApp backend reachable",
      ok: health.online,
      detail: health.online ? `${health.latency} ms response` : health.error || "No response",
    },
    {
      name: "Shared secret configured",
      ok: health.configured,
      detail: health.configured ? "Server-to-server authentication active" : "Add WHATSAPP_BACKEND_SECRET",
    },
    {
      name: "Session registry",
      ok: Boolean(stats),
      detail: stats ? `${stats.sessions ?? 0} tracked sessions` : "Stats endpoint unavailable",
    },
    {
      name: "Error counter",
      ok: (stats?.errors ?? 0) === 0,
      detail: `${stats?.errors ?? 0} errors since start`,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Reliability"
        title="API health"
        description="Live checks between this dashboard and the persistent WhatsApp backend."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="surface rounded-2xl p-4">
          <p className="text-[10.5px] uppercase tracking-wider text-white/35">Service</p>
          <div className="mt-2"><StatusPill status={health.online ? "connected" : "failed"} label={health.online ? "online" : "offline"} /></div>
        </div>
        <div className="surface rounded-2xl p-4">
          <p className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider text-white/35"><Clock className="h-3 w-3" /> Uptime</p>
          <p className="mt-1.5 font-display text-lg text-white">{fmtUptime(stats?.uptimeSeconds)}</p>
        </div>
        <div className="surface rounded-2xl p-4">
          <p className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider text-white/35"><Server className="h-3 w-3" /> Latency</p>
          <p className="mt-1.5 font-display text-lg text-white">{health.latency ? `${health.latency} ms` : "—"}</p>
        </div>
      </div>

      <div className="surface rounded-2xl p-5">
        <h2 className="font-display text-[14px] font-semibold text-white">Checks</h2>
        <div className="mt-3 divide-y divide-white/6">
          {checks.map((c) => (
            <div key={c.name} className="flex items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-2.5">
                {c.ok ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-400" />
                )}
                <div>
                  <p className="text-[12.5px] text-white/85">{c.name}</p>
                  <p className="text-[10.5px] text-white/30">{c.detail}</p>
                </div>
              </div>
              <StatusPill status={c.ok ? "success" : "failed"} label={c.ok ? "pass" : "attention"} />
            </div>
          ))}
        </div>
      </div>

      <div className="surface rounded-2xl p-5">
        <h2 className="font-display text-[14px] font-semibold text-white">Endpoints</h2>
        <div className="mt-3 space-y-1.5 font-mono text-[11.5px] text-white/45">
          {["GET /health", "POST /api/pair", "POST /api/qr", "GET /api/sessions/:key/status", "POST /api/config/sync", "GET /api/stats"].map((e) => (
            <p key={e}>{e}</p>
          ))}
        </div>
      </div>
    </div>
  );
}