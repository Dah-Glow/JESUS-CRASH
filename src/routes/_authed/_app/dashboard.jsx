import { createFileRoute, Link } from "@tanstack/react-router";
import { useRouter } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  BellRing,
  CircleDollarSign,
  MessageSquareCode,
  QrCode,
  RefreshCw,
  Server,
  Smartphone,
  Terminal,
  Wallet,
} from "lucide-react";
import { getOverview } from "@/lib/fns/user";
import { BackendNotice, EmptyState, PageHeader, StatCard, StatusPill } from "@/components/app/ui-bits";
import { fmtDateTime, fmtNumber, fmtUptime } from "@/lib/format";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/_app/dashboard")({
  loader: () => getOverview(),
  component: DashboardOverview,
});

const QUICK_ACTIONS = [
  { label: "Connect a number", to: "/connect", icon: QrCode, hint: "QR or pairing code" },
  { label: "Manage sessions", to: "/sessions", icon: Smartphone, hint: "Health & reconnects" },
  { label: "Browse commands", to: "/commands", icon: Terminal, hint: "24 safe commands" },
  { label: "Open wallet", to: "/wallet", icon: Wallet, hint: "Coins & history" },
];

function DashboardOverview() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const { wallet, stats, sessions, recentExecutions, activity, notifications, backend, profile } = data;
  const firstName = (profile?.display_name || "").split(" ")[0] || "there";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title={`Welcome back, ${firstName}`}
        description="Everything about your WhatsApp workspace in one place — live session health, command activity and your coin balance."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              className="border-white/12 bg-white/[0.03] text-white/70 hover:text-white"
              onClick={() => router.invalidate()}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
            </Button>
            <Button asChild size="sm" className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
              <Link to="/connect">
                <QrCode className="mr-1.5 h-3.5 w-3.5" /> Connect WhatsApp
              </Link>
            </Button>
          </>
        }
      />

      <BackendNotice configured={backend.configured} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total coins" value={fmtNumber(stats.coins)} hint="Server-validated wallet" icon={CircleDollarSign} tint="violet" />
        <StatCard
          label="Sessions"
          value={`${stats.connectedSessions}/${stats.totalSessions}`}
          hint="Connected / total"
          icon={Smartphone}
          tint="cyan"
        />
        <StatCard label="Available commands" value={fmtNumber(stats.commands)} hint="Enabled in catalogue" icon={MessageSquareCode} tint="magenta" />
        <StatCard label="Executions" value={fmtNumber(stats.executions)} hint="All time" icon={Activity} tint="emerald" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="surface rounded-2xl p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[14px] font-semibold text-white">Session health</h2>
            <Link to="/sessions" className="text-[11.5px] text-violet-300 hover:text-violet-200">
              View all
            </Link>
          </div>
          {sessions.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={Smartphone}
                title="No WhatsApp sessions yet"
                description="Link your first number with a QR code or pairing code to start receiving commands."
                action={
                  <Button asChild size="sm" className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
                    <Link to="/connect">Connect a number <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link>
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="mt-3 divide-y divide-white/6">
              {sessions.slice(0, 5).map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-white/90">{s.name}</p>
                    <p className="text-[11px] text-white/35">
                      {s.phone_masked || "number pending"} · {s.method === "qr" ? "QR" : "Pairing"} · last seen{" "}
                      {fmtDateTime(s.last_seen_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusPill status={s.health} label={`${s.health} health`} />
                    <StatusPill status={s.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface rounded-2xl p-5">
          <h2 className="font-display text-[14px] font-semibold text-white">Backend status</h2>
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="flex items-center gap-2 text-white/45"><Server className="h-3.5 w-3.5" /> Service</span>
              <StatusPill status={backend.online ? "connected" : backend.configured ? "failed" : "disconnected"} label={backend.online ? "online" : backend.configured ? "unreachable" : "not set"} />
            </div>
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="text-white/45">Response</span>
              <span className="text-white/80">{backend.latency ? `${backend.latency} ms` : "—"}</span>
            </div>
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="text-white/45">Uptime</span>
              <span className="text-white/80">{fmtUptime(stats.uptimeSeconds)}</span>
            </div>
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="text-white/45">Version</span>
              <span className="text-white/80">{backend.version || "—"}</span>
            </div>
          </div>
          <div className="mt-4 rounded-xl border border-white/8 bg-white/[0.02] p-3">
            <p className="text-[11px] uppercase tracking-wider text-white/30">Wallet</p>
            <p className="mt-1 font-display text-lg font-semibold text-white">{fmtNumber(wallet.balance)} coins</p>
            <p className="text-[11px] text-white/35">{fmtNumber(wallet.total_earned)} earned · {fmtNumber(wallet.total_spent)} spent</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="surface rounded-2xl p-5">
          <h2 className="font-display text-[14px] font-semibold text-white">Recent executions</h2>
          {recentExecutions.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-white/35">No commands have run yet.</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {recentExecutions.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-white/80">.{e.command}</p>
                    <p className="truncate text-[10.5px] text-white/30">{e.session_name || "session"} · {fmtDateTime(e.created_date)}</p>
                  </div>
                  <StatusPill status={e.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface rounded-2xl p-5">
          <h2 className="font-display text-[14px] font-semibold text-white">Recent activity</h2>
          {activity.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-white/35">Nothing logged yet.</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {activity.map((a) => (
                <div key={a.id} className="text-[12.5px]">
                  <p className="text-white/75">{a.action}</p>
                  <p className="text-[10.5px] text-white/30">{a.details || a.target || "—"} · {fmtDateTime(a.created_date)}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[14px] font-semibold text-white">Notifications</h2>
            <Link to="/notifications" className="text-[11.5px] text-violet-300 hover:text-violet-200">All</Link>
          </div>
          {notifications.length === 0 ? (
            <p className="mt-3 flex items-center gap-2 text-[12.5px] text-white/35">
              <BellRing className="h-3.5 w-3.5" /> Nothing new.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {notifications.slice(0, 4).map((n) => (
                <div key={n.id} className="text-[12.5px]">
                  <p className={n.read ? "text-white/60" : "text-white/90"}>{n.title}</p>
                  <p className="line-clamp-2 text-[10.5px] text-white/30">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div>
        <h2 className="mb-3 font-display text-[14px] font-semibold text-white">Quick actions</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK_ACTIONS.map(({ label, to, icon: Icon, hint }) => (
            <Link
              key={to}
              to={to}
              className="surface surface-hover group rounded-2xl p-4"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-violet-200">
                <Icon className="h-4 w-4" />
              </span>
              <p className="mt-3 text-[13px] font-medium text-white">{label}</p>
              <p className="text-[11px] text-white/35">{hint}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}