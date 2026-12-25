import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  ArrowLeft,
  ChevronsLeft,
  ChevronsRight,
  Github,
  LayoutDashboard,
  Menu,
  Puzzle,
  ScrollText,
  ShieldCheck,
  Terminal,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { BrandMark } from "@/components/brand/BrandMark";
import { cn } from "@/lib/utils";

export const ADMIN_NAV = [
  { label: "Overview", to: "/admin", icon: LayoutDashboard, exact: true },
  { label: "Users & coins", to: "/admin/users", icon: Users },
  { label: "Command center", to: "/admin/commands", icon: Terminal },
  { label: "Plugins", to: "/admin/plugins", icon: Puzzle },
  { label: "GitHub", to: "/admin/github", icon: Github },
  { label: "System logs", to: "/admin/logs", icon: ScrollText },
];

function isActive(pathname, item) {
  if (item.exact) return pathname === item.to || pathname === `${item.to}/`;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

function AdminNav({ pathname, collapsed = false, onNavigate }) {
  return (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {!collapsed && (
        <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground/70">
          Administration
        </p>
      )}
      {ADMIN_NAV.map((item) => {
        const active = isActive(pathname, item);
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
            <Icon className={cn("h-[18px] w-[18px] shrink-0", active && "text-magenta")} aria-hidden="true" />
            {!collapsed && <span className="truncate">{item.label}</span>}
          </Link>
        );
      })}

      <div className="pt-4">
        <Link
          to="/dashboard"
          onClick={onNavigate}
          title={collapsed ? "Back to workspace" : undefined}
          className={cn("nav-item", collapsed && "justify-center px-0")}
        >
          <ArrowLeft className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">Back to workspace</span>}
        </Link>
      </div>
    </nav>
  );
}

export function AdminShell({ children }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [collapsed, setCollapsed] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  return (
    <div className="min-h-screen">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-magenta/25 bg-[hsl(var(--sidebar-background))]/95 backdrop-blur-xl transition-[width] duration-300 lg:flex",
          collapsed ? "w-20" : "w-64"
        )}
      >
        <div className={cn("flex h-16 items-center gap-2 border-b border-magenta/20 px-4", collapsed && "justify-center px-0")}>
          <BrandMark size="sm" />
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate font-heading text-sm font-bold">Admin Console</p>
              <p className="truncate text-[10px] uppercase tracking-[0.2em] text-magenta">Restricted</p>
            </div>
          )}
        </div>

        <AdminNav pathname={pathname} collapsed={collapsed} />

        <div className="border-t border-magenta/20 p-3">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setCollapsed((value) => !value)}
            className={cn("h-9 gap-2 text-muted-foreground hover:text-foreground", collapsed ? "w-9 px-0" : "w-full justify-start")}
            aria-label={collapsed ? "Expand admin sidebar" : "Collapse admin sidebar"}
          >
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            {!collapsed && <span className="text-sm">Collapse</span>}
          </Button>
        </div>
      </aside>

      <div className={cn("transition-[padding] duration-300", collapsed ? "lg:pl-20" : "lg:pl-64")}>
        <header className="sticky top-0 z-30 border-b border-magenta/20 bg-background/85 backdrop-blur-xl">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setNavOpen(true)}
              aria-label="Open admin navigation"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <ShieldCheck className="hidden h-5 w-5 text-magenta sm:block" aria-hidden="true" />
            <p className="font-heading text-sm font-semibold">Jesus Crash V2 administration</p>
            <Badge variant="secondary" className="ml-auto border-magenta/40 bg-magenta/10 text-magenta">
              Admin
            </Badge>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] px-4 pb-24 pt-6 sm:px-6 lg:px-8">{children}</main>
      </div>

      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent side="left" className="flex w-[19rem] flex-col border-magenta/30 bg-[hsl(var(--sidebar-background))] p-0">
          <SheetTitle className="sr-only">Admin navigation</SheetTitle>
          <div className="flex h-16 items-center gap-2 border-b border-magenta/20 px-4">
            <BrandMark size="sm" />
            <p className="font-heading text-sm font-bold">Admin Console</p>
          </div>
          <AdminNav pathname={pathname} onNavigate={() => setNavOpen(false)} />
        </SheetContent>
      </Sheet>
    </div>
  );
}

export function AdminsOnly() {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border/70 bg-card/80 p-10 text-center">
        <ShieldCheck className="mx-auto h-8 w-8 text-muted-foreground" />
        <p className="mt-3 font-heading text-sm font-semibold">Administrators only</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          Your account does not have administrator access. Ask a workspace admin to grant it if you need it.
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/dashboard">Back to dashboard</Link>
        </Button>
      </div>
    </div>
  );
}