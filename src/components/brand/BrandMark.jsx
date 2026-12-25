import { cn } from "@/lib/utils";

export function BrandMark({ className, size = "md" }) {
  const dims = size === "lg" ? "h-14 w-14 text-lg" : size === "sm" ? "h-8 w-8 text-[11px]" : "h-10 w-10 text-sm";
  return (
    <div
      className={cn(
        "relative grid place-items-center rounded-2xl font-heading font-bold text-white shadow-lg",
        "bg-[linear-gradient(140deg,hsl(var(--grape))_0%,hsl(var(--magenta))_55%,hsl(var(--aqua))_100%)]",
        "shadow-[0_10px_30px_-12px_hsl(var(--grape)/0.9)]",
        dims,
        className
      )}
      aria-hidden="true"
    >
      <span className="tracking-tight">JC</span>
      <span className="absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/25" />
    </div>
  );
}

export function BrandWordmark({ compact = false }) {
  return (
    <div className="flex items-center gap-3">
      <BrandMark size={compact ? "sm" : "md"} />
      {!compact && (
        <div className="leading-tight">
          <p className="font-heading text-sm font-bold tracking-wide text-foreground">
            JESUS CRASH <span className="gradient-text">V2</span>
          </p>
          <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Bot Platform</p>
        </div>
      )}
    </div>
  );
}