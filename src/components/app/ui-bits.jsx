import { cn } from "@/lib/utils";

export function PageHeader({ eyebrow, title, description, actions, className }) {
  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div>
        {eyebrow && (
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-violet-300/80">{eyebrow}</p>
        )}
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-white sm:text-[28px]">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-white/45">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, icon: Icon, tint = "violet" }) {
  const tints = {
    violet: "from-violet-500/18 text-violet-200",
    cyan: "from-cyan-500/18 text-cyan-200",
    magenta: "from-fuchsia-500/18 text-fuchsia-200",
    emerald: "from-emerald-500/18 text-emerald-200",
    amber: "from-amber-500/18 text-amber-200",
  };
  return (
    <div className="surface relative overflow-hidden rounded-2xl p-4">
      <div className={cn("absolute inset-x-0 top-0 h-16 bg-gradient-to-b to-transparent opacity-70", tints[tint] || tints.violet)} />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-[10.5px] font-medium uppercase tracking-wider text-white/40">{label}</p>
          <p className="mt-1.5 font-display text-2xl font-semibold text-white">{value}</p>
          {hint && <p className="mt-1 text-[11px] text-white/35">{hint}</p>}
        </div>
        {Icon && (
          <span className={cn("grid h-8 w-8 place-items-center rounded-lg bg-white/5", tints[tint] || tints.violet)}>
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="surface flex flex-col items-center rounded-2xl px-6 py-12 text-center">
      {Icon && (
        <span className="grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.03] text-white/35">
          <Icon className="h-5 w-5" />
        </span>
      )}
      <h3 className="mt-4 font-display text-[15px] font-semibold text-white">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-white/40">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

const STATUS_STYLES = {
  connected: "bg-emerald-500/12 text-emerald-300 ring-emerald-400/25",
  success: "bg-emerald-500/12 text-emerald-300 ring-emerald-400/25",
  active: "bg-emerald-500/12 text-emerald-300 ring-emerald-400/25",
  good: "bg-emerald-500/12 text-emerald-300 ring-emerald-400/25",
  published: "bg-emerald-500/12 text-emerald-300 ring-emerald-400/25",
  waiting_qr: "bg-amber-500/12 text-amber-300 ring-amber-400/25",
  waiting_pairing: "bg-amber-500/12 text-amber-300 ring-amber-400/25",
  reconnecting: "bg-amber-500/12 text-amber-300 ring-amber-400/25",
  connecting: "bg-cyan-500/12 text-cyan-300 ring-cyan-400/25",
  initializing: "bg-white/8 text-white/60 ring-white/15",
  draft: "bg-white/8 text-white/60 ring-white/15",
  disconnected: "bg-white/8 text-white/50 ring-white/12",
  failed: "bg-rose-500/12 text-rose-300 ring-rose-400/25",
  suspended: "bg-rose-500/12 text-rose-300 ring-rose-400/25",
  poor: "bg-rose-500/12 text-rose-300 ring-rose-400/25",
  degraded: "bg-amber-500/12 text-amber-300 ring-amber-400/25",
  error: "bg-rose-500/12 text-rose-300 ring-rose-400/25",
  warning: "bg-amber-500/12 text-amber-300 ring-amber-400/25",
  info: "bg-cyan-500/12 text-cyan-300 ring-cyan-400/25",
};

export function StatusPill({ status, label }) {
  const key = String(status || "").toLowerCase();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-medium capitalize ring-1 ring-inset",
        STATUS_STYLES[key] || "bg-white/8 text-white/60 ring-white/15",
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {(label || status || "unknown").toString().replace(/_/g, " ")}
    </span>
  );
}

export function BackendNotice({ configured, error }) {
  if (configured) return null;
  return (
    <div className="rounded-2xl border border-amber-400/25 bg-amber-500/[0.07] p-4">
      <p className="font-display text-[13px] font-semibold text-amber-200">WhatsApp backend not connected</p>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-amber-100/60">
        {error ||
          "Add your Render service URL and shared secret in the app secrets (WHATSAPP_BACKEND_URL and WHATSAPP_BACKEND_SECRET). Until then, live QR codes and pairing codes cannot be generated."}
      </p>
    </div>
  );
}