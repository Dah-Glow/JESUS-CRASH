import { createFileRoute } from "@tanstack/react-router";
import { Bot, Lock, ShieldAlert } from "lucide-react";
import { listCommands } from "@/lib/fns/user";
import { PageHeader, StatusPill } from "@/components/app/ui-bits";
import { fmtNumber } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/plugins")({
  loader: () => listCommands(),
  component: AdminPlugins,
});

const MODULES = [
  { key: "menu", label: "Menu module", description: "Renders the published .menu with image, loading animation and audio." },
  { key: "general", label: "General module", description: "Ping, alive, uptime, time, date, quote, joke, fact, motivate, botinfo, owner, help." },
  { key: "group", label: "Group module", description: "Group info, admin list and rules." },
  { key: "media", label: "Media module", description: "Sticker creation (.s, .sticker) and sticker to image (.toimg)." },
  { key: "tools", label: "Tools module", description: "Weather, translate, define, calc and poll." },
  { key: "utility", label: "Utility module", description: "Shared helpers used by the other modules." },
];

function AdminPlugins() {
  const { commands } = Route.useLoaderData();
  const byCategory = commands.reduce((acc, c) => {
    (acc[c.category] ||= []).push(c);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Modules"
        title="Plugin management"
        description="Command modules shipped with the backend. Modules are reviewed code — arbitrary plugin uploads are disabled by design."
      />

      <div className="flex items-start gap-3 rounded-2xl border border-amber-400/25 bg-amber-500/[0.07] p-4">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <div className="text-[12.5px] leading-relaxed text-amber-100/70">
          <p className="font-medium text-amber-200">Uploads are disabled</p>
          <p className="mt-1">
            Users cannot upload JavaScript or plugins. A single malicious module would run inside a linked WhatsApp
            session, so the catalogue stays curated. Enable or disable individual commands in the Command Center.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {MODULES.map((m) => {
          const items = byCategory[m.key] || [];
          const enabled = items.filter((c) => c.enabled).length;
          return (
            <div key={m.key} className="surface rounded-2xl p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/5 text-violet-200">
                    <Bot className="h-4 w-4" />
                  </span>
                  <p className="font-display text-[13.5px] font-semibold text-white">{m.label}</p>
                </div>
                <StatusPill status={enabled ? "active" : "disconnected"} label={`${enabled}/${items.length}`} />
              </div>
              <p className="mt-2.5 text-[12px] leading-relaxed text-white/45">{m.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {items.slice(0, 8).map((c) => (
                  <span key={c.id} className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-white/45">
                    .{c.name}
                  </span>
                ))}
                {items.length > 8 && <span className="text-[10px] text-white/30">+{items.length - 8}</span>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="surface flex items-center justify-between rounded-2xl p-5">
        <div className="flex items-center gap-2 text-[12.5px] text-white/50">
          <Lock className="h-4 w-4 text-white/35" /> Total registered commands
        </div>
        <p className="font-display text-lg font-semibold text-white">{fmtNumber(commands.length)}</p>
      </div>
    </div>
  );
}