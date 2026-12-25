import { cn } from "@/lib/utils";

const STATUS_MAP = {
  connected: { label: "Connected", tone: "bg-success/15 text-success border-success/30", dot: "bg-success" },
  online: { label: "Online", tone: "bg-success/15 text-success border-success/30", dot: "bg-success" },
  pending: { label: "Awaiting code", tone: "bg-warning/15 text-warning border-warning/30", dot: "bg-warning" },
  connecting: { label: "Connecting", tone: "bg-azure/15 text-azure border-azure/30", dot: "bg-azure" },
  disconnected: { label: "Disconnected", tone: "bg-muted text-muted-foreground border-border", dot: "bg-muted-foreground" },
  offline: { label: "Offline", tone: "bg-muted text-muted-foreground border-border", dot: "bg-muted-foreground" },
  error: { label: "Error", tone: "bg-destructive/15 text-destructive border-destructive/30", dot: "bg-destructive" },
  expired: { label: "Expired", tone: "bg-warning/15 text-warning border-warning/30", dot: "bg-warning" },
  suspended: { label: "Suspended", tone: "bg-destructive/15 text-destructive border-destructive/30", dot: "bg-destructive" },
  active: { label: "Active", tone: "bg-success/15 text-success border-success/30", dot: "bg-success" },
  published: { label: "Published", tone: "bg-success/15 text-success border-success/30", dot: "bg-success" },
  draft: { label: "Draft", tone: "bg-muted text-muted-foreground border-border", dot: "bg-muted-foreground" },
  installed: { label: "Installed", tone: "bg-grape/15 text-grape border-grape/30", dot: "bg-grape" },
  approved: { label: "Approved", tone: "bg-success/15 text-success border-success/30", dot: "bg-success" },
  pending_review: { label: "Pending review", tone: "bg-warning/15 text-warning border-warning/30", dot: "bg-warning" },
  rejected: { label: "Rejected", tone: "bg-destructive/15 text-destructive border-destructive/30", dot: "bg-destructive" },
};

export function StatusPill({ status, label, className }) {
  const entry = STATUS_MAP[status] ?? {
    label: status ? String(status).replace(/_/g, " ") : "Unknown",
    tone: "bg-muted text-muted-foreground border-border",
    dot: "bg-muted-foreground",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold capitalize",
        entry.tone,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", entry.dot, (status === "connected" || status === "online") && "animate-pulse-dot")} />
      {label ?? entry.label}
    </span>
  );
}