import { cn } from "@/lib/utils";

const TONES = {
  grape: "from-grape/25 to-grape/0 text-grape",
  aqua: "from-aqua/25 to-aqua/0 text-aqua",
  magenta: "from-magenta/25 to-magenta/0 text-magenta",
  azure: "from-azure/25 to-azure/0 text-azure",
  success: "from-success/25 to-success/0 text-success",
  warning: "from-warning/25 to-warning/0 text-warning",
};

export function StatCard({ label, value, hint, icon: Icon, tone = "grape", loading = false }) {
  return (
    <div className="surface surface-hover relative overflow-hidden p-5">
      <div
        aria-hidden="true"
        className={cn("pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-gradient-to-br blur-2xl", TONES[tone])}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
          <p className="mt-2 font-heading text-2xl font-bold tabular-nums">
            {loading ? <span className="inline-block h-7 w-16 animate-pulse rounded-md bg-muted" /> : value}
          </p>
          {hint && <p className="mt-1 truncate text-xs text-muted-foreground">{hint}</p>}
        </div>
        {Icon && (
          <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border/70 bg-background/60", TONES[tone])}>
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
      </div>
    </div>
  );
}