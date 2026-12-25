import { Activity, Bell, LayoutDashboard, QrCode, Search, Settings, Smartphone, Terminal, Wallet } from "lucide-react";

const NAV = [
  { icon: LayoutDashboard, label: "Overview", active: true },
  { icon: QrCode, label: "Connect" },
  { icon: Smartphone, label: "Sessions" },
  { icon: Terminal, label: "Commands" },
  { icon: Wallet, label: "Wallet" },
  { icon: Activity, label: "Activity" },
  { icon: Settings, label: "Settings" },
];

const SESSIONS = [
  { name: "Main Store", number: "+1 555 •• 4821", status: "Connected", tone: "emerald" },
  { name: "Support Desk", number: "+1 555 •• 9037", status: "Connected", tone: "emerald" },
  { name: "Group Admin", number: "+1 555 •• 1174", status: "Reconnecting", tone: "amber" },
];

const BARS = [38, 52, 44, 66, 58, 74, 62, 88, 71, 94, 82, 68];

export default function DashboardPreview({ className = "" }) {
  return (
    <div className={`relative ${className}`}>
      <div className="pointer-events-none absolute -inset-6 rounded-[2.5rem] bg-gradient-to-tr from-violet-600/25 via-fuchsia-500/10 to-cyan-400/20 blur-3xl" />
      <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#0a0814]/95 shadow-[0_50px_120px_-50px_rgba(0,0,0,1)]">
        <div className="flex items-center gap-2 border-b border-white/8 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
          <div className="ml-3 flex flex-1 items-center gap-2 rounded-md bg-white/5 px-2.5 py-1 text-[10px] text-white/40">
            <Search className="h-3 w-3" /> app.jesus-crash-v2.io/dashboard
          </div>
        </div>

        <div className="flex">
          <aside className="hidden w-40 shrink-0 border-r border-white/8 p-3 sm:block">
            <div className="mb-4 flex items-center gap-2 px-1">
              <span className="h-6 w-6 rounded-lg bg-gradient-to-br from-violet-500 to-cyan-400" />
              <span className="font-display text-[11px] font-semibold text-white">JESUS-CRASH-V2</span>
            </div>
            <div className="space-y-1">
              {NAV.map(({ icon: Icon, label, active }) => (
                <div
                  key={label}
                  className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] ${
                    active ? "bg-violet-500/15 text-violet-200 ring-1 ring-inset ring-violet-400/25" : "text-white/45"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" /> {label}
                </div>
              ))}
            </div>
          </aside>

          <div className="min-w-0 flex-1 p-3.5 sm:p-4">
            <div className="mb-3.5 flex items-center justify-between">
              <div>
                <p className="font-display text-[13px] font-semibold text-white">Good evening, Dawens</p>
                <p className="text-[10px] text-white/40">3 sessions online · bot healthy</p>
              </div>
              <span className="grid h-7 w-7 place-items-center rounded-lg border border-white/10 bg-white/5">
                <Bell className="h-3.5 w-3.5 text-white/60" />
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "Coins", value: "1,250", tint: "from-violet-500/20" },
                { label: "Sessions", value: "3", tint: "from-cyan-500/20" },
                { label: "Executions", value: "8.4k", tint: "from-fuchsia-500/20" },
              ].map((s) => (
                <div
                  key={s.label}
                  className={`rounded-lg border border-white/8 bg-gradient-to-b ${s.tint} to-transparent p-2`}
                >
                  <p className="text-[9px] uppercase tracking-wider text-white/40">{s.label}</p>
                  <p className="font-display text-sm font-semibold text-white">{s.value}</p>
                </div>
              ))}
            </div>

            <div className="mt-2.5 rounded-lg border border-white/8 bg-white/[0.02] p-2.5">
              <div className="mb-2 flex items-end justify-between">
                <p className="text-[10px] font-medium text-white/60">Command activity</p>
                <p className="text-[9px] text-emerald-300">+18% this week</p>
              </div>
              <div className="flex h-16 items-end gap-1">
                {BARS.map((h, i) => (
                  <div
                    key={i}
                    style={{ height: `${h}%` }}
                    className="flex-1 rounded-sm bg-gradient-to-t from-violet-600/70 to-cyan-400/80"
                  />
                ))}
              </div>
            </div>

            <div className="mt-2.5 space-y-1.5">
              {SESSIONS.map((s) => (
                <div
                  key={s.name}
                  className="flex items-center justify-between rounded-lg border border-white/8 bg-white/[0.02] px-2.5 py-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        s.tone === "emerald" ? "bg-emerald-400" : "bg-amber-400"
                      }`}
                    />
                    <div>
                      <p className="text-[10px] font-medium text-white/85">{s.name}</p>
                      <p className="text-[9px] text-white/35">{s.number}</p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9px] ${
                      s.tone === "emerald"
                        ? "bg-emerald-500/12 text-emerald-300"
                        : "bg-amber-500/12 text-amber-300"
                    }`}
                  >
                    {s.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}