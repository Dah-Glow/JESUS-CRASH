import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, AlertTriangle, Terminal } from "lucide-react";
import { listActivity } from "@/lib/fns/user";
import { EmptyState, PageHeader, StatusPill } from "@/components/app/ui-bits";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/_app/activity")({
  loader: () => listActivity(),
  component: ActivityPage,
});

const TABS = [
  { key: "activity", label: "Account activity" },
  { key: "executions", label: "Command executions" },
  { key: "events", label: "Session history" },
];

function ActivityPage() {
  const { activity, executions, events } = Route.useLoaderData();
  const [tab, setTab] = useState("activity");

  const errors = events.filter((e) => e.level === "error");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Audit"
        title="Activity logs"
        description="A readable history of what happened in your workspace — account actions, command runs, session events and errors."
      />

      <div className="inline-flex flex-wrap rounded-xl border border-white/10 bg-white/[0.03] p-1">
        {TABS.map((t) => (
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

      {errors.length > 0 && tab === "events" && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {errors.length} error event{errors.length > 1 ? "s" : ""} recorded.
        </div>
      )}

      {tab === "activity" &&
        (activity.length === 0 ? (
          <EmptyState icon={Activity} title="No activity yet" description="Actions you take in the dashboard are logged here." />
        ) : (
          <div className="surface divide-y divide-white/6 overflow-hidden rounded-2xl">
            {activity.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-[12.5px] text-white/85">{a.action}</p>
                  <p className="truncate text-[10.5px] text-white/30">{a.details || a.target || "—"}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusPill status={a.level} />
                  <span className="text-[10.5px] text-white/25">{fmtDateTime(a.created_date)}</span>
                </div>
              </div>
            ))}
          </div>
        ))}

      {tab === "executions" &&
        (executions.length === 0 ? (
          <EmptyState icon={Terminal} title="No executions" description="Command runs appear once a session is connected." />
        ) : (
          <div className="surface overflow-hidden rounded-2xl">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-white/8 text-[10.5px] uppercase tracking-wider text-white/35">
                  <th className="px-4 py-3 font-medium">Command</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="hidden px-4 py-3 font-medium sm:table-cell">Session</th>
                  <th className="px-4 py-3 font-medium">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {executions.map((e) => (
                  <tr key={e.id} className="text-[12.5px]">
                    <td className="px-4 py-3 font-mono text-white/80">.{e.command}</td>
                    <td className="px-4 py-3"><StatusPill status={e.status} /></td>
                    <td className="hidden px-4 py-3 text-white/45 sm:table-cell">{e.session_name || "—"}</td>
                    <td className="px-4 py-3 text-white/40">{fmtDateTime(e.created_date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {tab === "events" &&
        (events.length === 0 ? (
          <EmptyState icon={Activity} title="No session events" description="Connection, reconnection and error events will be listed here." />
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