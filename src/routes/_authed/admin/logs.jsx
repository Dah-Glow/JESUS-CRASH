import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Activity } from "lucide-react";
import { adminLogs } from "@/lib/fns/admin";
import { EmptyState, PageHeader, StatusPill } from "@/components/app/ui-bits";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/logs")({
  loader: () => adminLogs({ data: {} }),
  component: AdminLogs,
});

const LEVELS = ["all", "info", "warning", "error"];

function AdminLogs() {
  const { logs, events } = Route.useLoaderData();
  const [level, setLevel] = useState("all");
  const [tab, setTab] = useState("activity");

  const filtered = level === "all" ? logs : logs.filter((l) => l.level === level);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Audit"
        title="Activity logs"
        description="Every action taken across the platform, by members and by operators."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
          {[
            { key: "activity", label: "Account activity" },
            { key: "events", label: "Session events" },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-[12px] transition-colors",
                tab === t.key ? "bg-white/10 text-white" : "text-white/45 hover:text-white/75",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "activity" && (
          <div className="flex flex-wrap gap-1.5">
            {LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLevel(l)}
                className={cn(
                  "rounded-full px-3 py-1 text-[11px] capitalize",
                  level === l ? "bg-white/10 text-white" : "bg-white/5 text-white/45 hover:text-white/70",
                )}
              >
                {l}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === "activity" &&
        (filtered.length === 0 ? (
          <EmptyState icon={Activity} title="No logs" description="Nothing recorded for this filter." />
        ) : (
          <div className="surface divide-y divide-white/6 overflow-hidden rounded-2xl">
            {filtered.map((l) => (
              <div key={l.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-[12.5px] text-white/85">{l.action}</p>
                  <p className="truncate text-[10.5px] text-white/30">
                    {l.actor_email || l.user_id || "system"} · {l.details || l.target || "—"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusPill status={l.level} />
                  <span className="text-[10.5px] text-white/25">{fmtDateTime(l.created_date)}</span>
                </div>
              </div>
            ))}
          </div>
        ))}

      {tab === "events" &&
        (events.length === 0 ? (
          <EmptyState icon={Activity} title="No session events" description="Connection events appear as sessions come online." />
        ) : (
          <div className="surface divide-y divide-white/6 overflow-hidden rounded-2xl">
            {events.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-[12.5px] text-white/85">{e.message}</p>
                  <p className="text-[10.5px] text-white/30">{e.session_name || "session"} · {e.type}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusPill status={e.level} />
                  <span className="text-[10.5px] text-white/25">{fmtDateTime(e.created_date)}</span>
                </div>
              </div>
            ))}
          </div>
        ))}
    </div>
  );
}