import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutGrid } from "lucide-react";
import { MOBILE_TABS, isActivePath } from "@/components/layout/navConfig";
import { cn } from "@/lib/utils";

export function MobileNav({ onOpenNav }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-[hsl(var(--sidebar-background))]/95 backdrop-blur-xl lg:hidden"
      style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      aria-label="Primary"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 items-end px-2 pt-1.5">
        {MOBILE_TABS.map((tab) => {
          const active = isActivePath(pathname, tab.to);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition-colors",
                active ? "text-foreground" : "text-muted-foreground"
              )}
            >
              <span
                className={cn(
                  "grid h-8 w-8 place-items-center rounded-xl transition-all",
                  active && "bg-gradient-to-br from-grape/30 to-aqua/20 text-aqua shadow-[0_0_18px_-6px_hsl(var(--grape))]"
                )}
              >
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <span className="truncate">{tab.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={onOpenNav}
          className="flex flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-medium text-muted-foreground"
        >
          <span className="grid h-8 w-8 place-items-center rounded-xl">
            <LayoutGrid className="h-[18px] w-[18px]" />
          </span>
          <span>More</span>
        </button>
      </div>
    </nav>
  );
}