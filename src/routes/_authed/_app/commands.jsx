import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { History, Search, Terminal } from "lucide-react";
import { listCommands } from "@/lib/fns/user";
import { EmptyState, PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Input } from "@/components/ui/input";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/_app/commands")({
  loader: () => listCommands(),
  component: CommandsPage,
});

const CATEGORY_LABELS = {
  menu: "Menu",
  general: "General",
  utility: "Utility",
  group: "Group",
  media: "Media",
  tools: "Tools",
};

function CommandsPage() {
  const { commands, executions, counts } = Route.useLoaderData();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("catalogue");

  const filtered = commands.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      (c.description || "").toLowerCase().includes(query.toLowerCase()) ||
      (c.category || "").toLowerCase().includes(query.toLowerCase()),
  );

  const grouped = filtered.reduce((acc, c) => {
    const key = c.category || "general";
    (acc[key] ||= []).push(c);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Commands"
        title="Command catalogue"
        description="The official, reviewed command set executed by your connected sessions. The platform owner controls what runs — you control what's enabled."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
          {[
            { key: "catalogue", label: "Catalogue" },
            { key: "history", label: "Execution history" },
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

        {tab === "catalogue" && (
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search commands…"
              className="border-white/12 bg-white/[0.03] pl-9 text-white placeholder:text-white/25"
            />
          </div>
        )}
      </div>

      {tab === "catalogue" ? (
        filtered.length === 0 ? (
          <EmptyState icon={Terminal} title="No commands match" description="Try a different name or category." />
        ) : (
          <div className="space-y-6">
            {Object.entries(grouped).map(([category, items]) => (
              <div key={category}>
                <div className="mb-2.5 flex items-center gap-2">
                  <h2 className="font-display text-[13px] font-semibold uppercase tracking-wider text-white/70">
                    {CATEGORY_LABELS[category] || category}
                  </h2>
                  <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-white/40">{items.length}</span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {items.map((c) => (
                    <div key={c.id} className="surface rounded-xl p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-[13px] font-medium text-violet-200">.{c.name}</p>
                          <p className="mt-1 text-[12px] leading-relaxed text-white/45">{c.description}</p>
                        </div>
                        <StatusPill status={c.enabled ? "active" : "disconnected"} label={c.enabled ? "enabled" : "disabled"} />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-[10.5px] text-white/30">
                        <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono">{c.usage || `.${c.name}`}</span>
                        <span className="rounded bg-white/5 px-1.5 py-0.5 capitalize">{c.permission}</span>
                        <span>{fmtNumber(c.execution_count)} runs</span>
                        {counts[c.name] ? <span className="text-emerald-300/70">you: {counts[c.name]}</span> : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      ) : executions.length === 0 ? (
        <EmptyState
          icon={History}
          title="No executions yet"
          description="Once a session is connected, every command run appears here with its result and latency."
        />
      ) : (
        <div className="surface overflow-hidden rounded-2xl">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-white/8 text-[10.5px] uppercase tracking-wider text-white/35">
                <th className="px-4 py-3 font-medium">Command</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">Session</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">Latency</th>
                <th className="px-4 py-3 font-medium">When</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {executions.map((e) => (
                <tr key={e.id} className="text-[12.5px]">
                  <td className="px-4 py-3 font-mono text-white/80">.{e.command}</td>
                  <td className="hidden px-4 py-3 text-white/45 sm:table-cell">{e.session_name || "—"}</td>
                  <td className="px-4 py-3"><StatusPill status={e.status} /></td>
                  <td className="hidden px-4 py-3 text-white/45 sm:table-cell">{e.latency_ms ? `${e.latency_ms} ms` : "—"}</td>
                  <td className="px-4 py-3 text-white/40">{fmtDateTime(e.created_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}