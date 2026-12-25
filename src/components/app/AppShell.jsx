import { useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { Bell, ChevronsLeft, ChevronsRight, LogOut, Menu as MenuIcon, ShieldCheck, Sparkles, User } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { USER_NAV } from "@/components/app/nav-config";
import Brand from "@/components/landing/Brand";
import MobileTabBar from "@/components/app/MobileTabBar";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

function NavLinks({ onNavigate, collapsed }) {
  const { pathname } = useLocation();
  return (
    <nav className="flex flex-col gap-0.5">
      {USER_NAV.map(({ label, to, icon: Icon }) => {
        const active = pathname === to;
        return (
          <Link
            key={to}
            to={to}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] transition-all",
              active
                ? "bg-gradient-to-r from-violet-500/20 to-cyan-500/10 text-white ring-1 ring-inset ring-violet-400/25"
                : "text-white/50 hover:bg-white/5 hover:text-white/90",
              collapsed && "justify-center px-2",
            )}
            title={collapsed ? label : undefined}
          >
            <Icon className={cn("h-4 w-4 shrink-0", active ? "text-violet-300" : "text-white/40 group-hover:text-white/70")} />
            {!collapsed && <span className="truncate">{label}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarBody({ collapsed, onNavigate, user, onToggle }) {
  return (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-16 items-center border-b border-white/8 px-4", collapsed && "justify-center px-2")}>
        {collapsed ? <Brand compact /> : <Brand />}
      </div>
      <div className="scrollbar-thin flex-1 overflow-y-auto px-2.5 py-4">
        {!collapsed && (
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/25">Workspace</p>
        )}
        <NavLinks onNavigate={onNavigate} collapsed={collapsed} />

        {user?.role === "admin" && (
          <>
            {!collapsed && (
              <p className="mb-2 mt-5 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/25">Operator</p>
            )}
            <Link
              to="/admin"
              onClick={onNavigate}
              className={cn(
                "mt-1 flex items-center gap-3 rounded-xl border border-cyan-400/20 bg-cyan-500/10 px-3 py-2.5 text-[13px] text-cyan-200 transition-colors hover:bg-cyan-500/15",
                collapsed && "justify-center px-2",
              )}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              {!collapsed && "Admin Console"}
            </Link>
          </>
        )}
      </div>
      <div className="border-t border-white/8 p-3">
        <button
          type="button"
          onClick={onToggle}
          className="hidden w-full items-center justify-center gap-2 rounded-lg px-2 py-2 text-[11px] text-white/35 transition-colors hover:bg-white/5 hover:text-white/70 lg:flex"
        >
          {collapsed ? <ChevronsRight className="h-3.5 w-3.5" /> : <><ChevronsLeft className="h-3.5 w-3.5" /> Collapse</>}
        </button>
      </div>
    </div>
  );
}

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#05040a]">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden border-r border-white/8 bg-[#07060f]/95 backdrop-blur-xl transition-[width] duration-300 lg:block",
          collapsed ? "w-[76px]" : "w-64",
        )}
      >
        <SidebarBody collapsed={collapsed} user={user} onToggle={() => setCollapsed((v) => !v)} />
      </aside>

      <div className={cn("transition-[padding] duration-300", collapsed ? "lg:pl-[76px]" : "lg:pl-64")}>
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-white/8 bg-[#05040a]/85 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-white lg:hidden"
                  aria-label="Open navigation"
                >
                  <MenuIcon className="h-4 w-4" />
                </button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 border-white/10 bg-[#07060f] p-0">
                <SheetTitle className="sr-only">Navigation</SheetTitle>
                <SidebarBody collapsed={false} user={user} onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>

            <div className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10.5px] text-white/45 sm:flex">
              <Sparkles className="h-3 w-3 text-violet-300" /> Workspace
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/notifications"
              className="relative grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-white/60 transition-colors hover:text-white"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
            </Link>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] py-1.5 pl-1.5 pr-3 transition-colors hover:border-white/20"
                >
                  <span className="grid h-6 w-6 place-items-center rounded-lg bg-gradient-to-br from-violet-500 to-cyan-500 text-[10px] font-semibold text-white">
                    {(user?.full_name || user?.email || "U").slice(0, 1).toUpperCase()}
                  </span>
                  <span className="hidden max-w-[140px] truncate text-[12px] text-white/75 sm:block">
                    {user?.full_name || user?.email}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 border-white/10 bg-[#0b0916]">
                <DropdownMenuLabel className="text-[11px] font-normal text-white/40">{user?.email}</DropdownMenuLabel>
                <DropdownMenuSeparator className="bg-white/10" />
                <DropdownMenuItem asChild className="text-[13px] text-white/75 focus:bg-white/5 focus:text-white">
                  <Link to="/profile"><User className="mr-2 h-3.5 w-3.5" /> Profile</Link>
                </DropdownMenuItem>
                {user?.role === "admin" && (
                  <DropdownMenuItem asChild className="text-[13px] text-cyan-200 focus:bg-white/5 focus:text-cyan-100">
                    <Link to="/admin"><ShieldCheck className="mr-2 h-3.5 w-3.5" /> Admin Console</Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator className="bg-white/10" />
                <DropdownMenuItem
                  className="text-[13px] text-rose-300 focus:bg-rose-500/10 focus:text-rose-200"
                  onClick={() => logout()}
                >
                  <LogOut className="mr-2 h-3.5 w-3.5" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 py-7 pb-28 sm:px-6 lg:py-10">{children}</main>
      </div>
      <MobileTabBar />
    </div>
  );
}