import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronsLeft, ChevronsRight, LogOut } from "lucide-react";
import { BrandMark, BrandWordmark } from "@/components/brand/BrandMark";
import { ADMIN_SECTION, NAV_SECTIONS, isActivePath } from "@/components/layout/navConfig";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";

export function SidebarNav({ collapsed = false, isAdmin = false, onNavigate }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const sections = isAdmin ? [...NAV_SECTIONS, ADMIN_SECTION] : NAV_SECTIONS;

  return (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {sections.map((section) => (
        <div key={section.label}>
          {!collapsed && (
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground/70">
              {section.label}
            </p>
          )}
          <div className="space-y-1">
            {section.items.map((item) => {
              const active = isActivePath(pathname, item.to);
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  data-active={active}
                  title={collapsed ? item.label : undefined}
                  className={cn("nav-item", collapsed && "justify-center px-0")}
                >
                  <Icon className={cn("h-[18px] w-[18px] shrink-0", active && "text-aqua")} aria-hidden="true" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar({ collapsed, onToggle, isAdmin }) {
  const { logout } = useAuth();

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-border/70 bg-[hsl(var(--sidebar-background))]/95 backdrop-blur-xl transition-[width] duration-300 lg:flex",
        collapsed ? "w-20" : "w-64"
      )}
    >
      <div className={cn("flex h-16 items-center border-b border-border/70 px-4", collapsed && "justify-center px-0")}>
        {collapsed ? (
          <Link to="/dashboard" aria-label="Jesus Crash V2 home">
            <BrandMark size="sm" />
          </Link>
        ) : (
          <Link to="/dashboard" aria-label="Jesus Crash V2 home">
            <BrandWordmark />
          </Link>
        )}
      </div>

      <SidebarNav collapsed={collapsed} isAdmin={isAdmin} />

      <div className="border-t border-border/70 p-3">
        <div className={cn("flex items-center gap-2", collapsed && "flex-col")}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggle}
            className="h-9 w-9 text-muted-foreground hover:text-foreground"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => logout()}
            className={cn("h-9 gap-2 text-muted-foreground hover:text-foreground", collapsed ? "w-9 px-0" : "flex-1 justify-start")}
          >
            <LogOut className="h-4 w-4" />
            {!collapsed && <span className="text-sm">Sign out</span>}
          </Button>
        </div>
      </div>
    </aside>
  );
}