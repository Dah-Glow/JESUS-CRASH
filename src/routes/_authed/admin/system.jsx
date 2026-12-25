import { createFileRoute } from "@tanstack/react-router";
import { FileWarning, ServerCog } from "lucide-react";
import { adminSystem } from "@/lib/fns/admin";
import { EmptyState, PageHeader, StatusPill } from "@/components/app/ui-bits";
import { fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/system")({
  loader: () => adminSystem(),
  component: AdminSystem,
});

function AdminSystem() {
  const { health, logs, settings } = Route.useLoaderData();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Diagnostics"
        title="System logs"
        description="Raw log lines streamed from the persistent WhatsApp backend, plus the recorded platform settings."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="surface rounded-2xl p-4">
          <p className="text-[10.5px] uppercase tracking-wider text-white/35">Backend</p>
          <div className="mt-2"><StatusPill status={health.online ? "connected" : health.configured ? "failed" : "disconnected"} /></div>
        </div>
        <div className="surface rounded-2xl p-4">
          <p className="text-[10.5px] uppercase tracking-wider text-white/35">HTTP status</p>
          <p className="mt-1.5 font-display text-lg text-white">{health.status || "—"}</p>
        </div>
        <div className="surface rounded-2xl p-4">
          <p className="text-[10.5px] uppercase tracking-wider text-white/35">Log lines</p>
          <p className="mt-1.5 font-display text-lg text-white">{logs.length}</p>
        </div>
      </div>

      {logs.length === 0 ? (
        <EmptyState
          icon={FileWarning}
          title="No backend log lines"
          description={health.error || "The backend is not reachable or has not logged anything yet."}
        />
      ) : (
        <div className="surface overflow-hidden rounded-2xl">
          <div className="border-b border-white/8 px-4 py-2.5 font-mono text-[10.5px] text-white/35">
            backend · last {logs.length} lines
          </div>
          <pre className="max-h-[420px] overflow-auto p-4 font-mono text-[11px] leading-relaxed text-white/60 scrollbar-thin">
            {logs
              .map((l) => `${l.time ? new Date(l.time).toISOString() : "—"}  ${String(l.level || "info").toUpperCase()}  ${l.message || l.msg || ""}`)
              .join("\n")}
          </pre>
        </div>
      )}

      <div className="surface rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <ServerCog className="h-4 w-4 text-cyan-300" />
          <h2 className="font-display text-[14px] font-semibold text-white">Recorded settings</h2>
        </div>
        {settings.length === 0 ? (
          <p className="mt-3 text-[12.5px] text-white/35">No settings recorded yet — add them in Application Settings.</p>
        ) : (
          <div className="mt-3 divide-y divide-white/6">
            {settings.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-[12px]">
                <span className="font-mono text-white/60">{s.key}</span>
                <span className="truncate text-white/40">{s.value}</span>
                <span className="shrink-0 text-[10.5px] text-white/25">{fmtDateTime(s.updated_date)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}