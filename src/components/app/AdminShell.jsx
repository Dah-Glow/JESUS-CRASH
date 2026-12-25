import { Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Menu as MenuIcon, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { ADMIN_NAV } from "@/components/app/nav-config";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

function AdminLinks({ onNavigate }) {
  const { pathname } = useLocation();
  return (
    <nav className="flex flex-col gap-0.5">
      {ADMIN_NAV.map(({ label, to, icon: Icon }) => {
        const active = pathname === to;
        return (
          <Link
            key={to}
            to={to}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] transition-all",
              active
                ? "bg-cyan-500/15 text-white ring-1 ring-inset ring-cyan-400/30"
                : "text-white/45 hover:bg-white/5 hover:text-white/85",
            )}
          >
            <Icon className={cn("h-4 w-4 shrink-0", active ? "text-cyan-300" : "text-white/35")} />
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function AdminSidebarBody({ onNavigate }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2 border-b border-white/8 px-4">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-cyan-500 to-violet-500">
          <ShieldCheck className="h-4 w-4 text-white" />
        </span>
        <div>
          <p className="font-display text-[13px] font-semibold text-white">Admin Console</p>
          <p className="text-[10px] text-white/35">Platform operator</p>
        </div>
      </div>
      <div className="scrollbar-thin flex-1 overflow-y-auto px-2.5 py-4">
        <AdminLinks onNavigate={onNavigate} />
      </div>
      <div className="border-t border-white/8 p-3">
        <Link
          to="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-[11.5px] text-white/40 transition-colors hover:bg-white/5 hover:text-white/80"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to dashboard
        </Link>
      </div>
    </div>
  );
}

export default function AdminShell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  if (user && user.role !== "admin") {
    return (
      <div className="grid min-h-screen place-items-center bg-[#05040a] px-6">
        <div className="surface max-w-sm rounded-2xl p-7 text-center">
          <ShieldCheck className="mx-auto h-8 w-8 text-rose-400" />
          <h1 className="mt-4 font-display text-lg font-semibold text-white">Administrator access only</h1>
          <p className="mt-2 text-[13px] text-white/45">Your account does not have operator permissions.</p>
          <button
            type="button"
            onClick={() => navigate({ to: "/dashboard" })}
            className="mt-5 w-full rounded-xl bg-white px-4 py-2.5 text-[13px] font-semibold text-[#0a0714]"
          >
            Back to dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#05040a]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-white/8 bg-[#06060d]/95 backdrop-blur-xl lg:block">
        <AdminSidebarBody />
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-cyan-400/10 bg-[#05040a]/85 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-white lg:hidden"
                  aria-label="Open admin navigation"
                >
                  <MenuIcon className="h-4 w-4" />
                </button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 border-white/10 bg-[#06060d] p-0">
                <SheetTitle className="sr-only">Admin navigation</SheetTitle>
                <AdminSidebarBody onNavigate={() => setOpen(false)} />
              </SheetContent>
            </Sheet>
            <span className="rounded-full border border-cyan-400/25 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
              Operator mode
            </span>
          </div>
          <span className="max-w-[180px] truncate text-[12px] text-white/45">{user?.email}</span>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 pb-12 sm:px-6 lg:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}