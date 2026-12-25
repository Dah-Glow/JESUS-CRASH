import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Search, Smartphone } from "lucide-react";
import { adminSessions } from "@/lib/fns/admin";
import { EmptyState, PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Input } from "@/components/ui/input";
import { fmtDateTime, fmtNumber } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/sessions")({
  loader: () => adminSessions(),
  component: AdminSessions,
});

function AdminSessions() {
  const { sessions } = Route.useLoaderData();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");

  const filtered = sessions.filter((s) => {
    const matchQuery =
      (s.name || "").toLowerCase().includes(query.toLowerCase()) ||
      (s.owner_email || "").toLowerCase().includes(query.toLowerCase()) ||
      (s.phone_masked || "").includes(query);
    return matchQuery && (status === "all" || s.status === status);
  });

  const counts = sessions.reduce((acc, s) => {
    acc[s.status] = (acc[s.status] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sessions"
        title="WhatsApp sessions"
        description="Every linked number across the platform, its owner, method and health."
        actions={
          <div className="relative w-full sm:w-60">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search session or owner…"
              className="border-white/12 bg-white/[0.03] pl-9 text-white placeholder:text-white/25"
            />
          </div>
        }
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setStatus("all")}
          className={`rounded-full px-3 py-1 text-[11px] ${status === "all" ? "bg-white/10 text-white" : "bg-white/5 text-white/45"}`}
        >
          All {sessions.length}
        </button>
        {Object.entries(counts).map(([key, count]) => (
          <button
            key={key}
            type="button"
            onClick={() => setStatus(key)}
            className={`rounded-full px-3 py-1 text-[11px] capitalize ${
              status === key ? "bg-white/10 text-white" : "bg-white/5 text-white/45"
            }`}
          >
            {key.replace(/_/g, " ")} {count}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={Smartphone} title="No sessions" description="No linked numbers match this filter." />
      ) : (
        <div className="surface overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[720px] text-left">
            <thead>
              <tr className="border-b border-white/8 text-[10.5px] uppercase tracking-wider text-white/35">
                <th className="px-4 py-3 font-medium">Session</th>
                <th className="px-4 py-3 font-medium">Owner</th>
                <th className="px-4 py-3 font-medium">Method</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Runs</th>
                <th className="px-4 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {filtered.map((s) => (
                <tr key={s.id} className="text-[12.5px]">
                  <td className="px-4 py-3">
                    <p className="text-white/85">{s.name}</p>
                    <p className="text-[10.5px] text-white/30">{s.phone_masked || "—"}</p>
                  </td>
                  <td className="px-4 py-3 text-white/50">{s.owner_email}</td>
                  <td className="px-4 py-3 capitalize text-white/50">{s.method}</td>
                  <td className="px-4 py-3"><StatusPill status={s.status} /></td>
                  <td className="px-4 py-3 font-mono text-white/60">{fmtNumber(s.execution_count)}</td>
                  <td className="px-4 py-3 text-white/40">{fmtDateTime(s.created_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}