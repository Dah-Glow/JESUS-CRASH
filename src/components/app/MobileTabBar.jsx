import { Link, useLocation } from "@tanstack/react-router";
import { MOBILE_TABS } from "@/components/app/nav-config";
import { cn } from "@/lib/utils";

// One-handed bottom navigation for phones and small tablets.
export default function MobileTabBar() {
  const { pathname } = useLocation();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#07060f]/95 backdrop-blur-xl lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Primary"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {MOBILE_TABS.map(({ label, to, icon: Icon }) => {
          const active = pathname === to;
          return (
            <Link
              key={to}
              to={to}
              className={cn(
                "flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] transition-colors",
                active ? "text-white" : "text-white/40",
              )}
            >
              <Icon className={cn("h-5 w-5", active && "text-violet-300")} />
              <span className="truncate">{label}</span>
              <span className={cn("h-0.5 w-6 rounded-full", active ? "bg-gradient-to-r from-violet-400 to-cyan-400" : "bg-transparent")} />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}