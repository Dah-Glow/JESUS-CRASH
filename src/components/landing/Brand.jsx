import { Link } from "@tanstack/react-router";
import { Zap } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Brand({ compact = false, className }) {
  return (
    <Link to="/" className={cn("group flex items-center gap-2.5", className)}>
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-cyan-400 shadow-[0_10px_30px_-10px_rgba(139,92,246,0.9)]">
        <Zap className="h-4.5 w-4.5 text-white" strokeWidth={2.6} />
        <span className="absolute inset-0 rounded-xl ring-1 ring-inset ring-white/25" />
      </span>
      {!compact && (
        <span className="font-display text-[1.05rem] font-semibold tracking-tight text-white">
          JESUS-CRASH<span className="text-gradient">-V2</span>
        </span>
      )}
    </Link>
  );
}