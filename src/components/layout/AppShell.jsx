import { useEffect, useState } from "react";
import { MobileNav } from "@/components/layout/MobileNav";
import { Sidebar, SidebarNav } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { BrandWordmark } from "@/components/brand/BrandMark";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";

export function AppShell({ children }) {
  const { user } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    const stored = window.localStorage.getItem("jc-sidebar-collapsed");
    if (stored === "1") setCollapsed(true);
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem("jc-sidebar-collapsed", next ? "1" : "0");
      return next;
    });
  }

  return (
    <div className="min-h-screen">
      <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} isAdmin={isAdmin} />

      <div className={cn("transition-[padding] duration-300", collapsed ? "lg:pl-20" : "lg:pl-64")}>
        <Topbar onOpenNav={() => setNavOpen(true)} />

        <main className="mx-auto w-full max-w-[1440px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12">{children}</main>
      </div>

      <MobileNav onOpenNav={() => setNavOpen(true)} />

      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent side="left" className="flex w-[19rem] flex-col border-border/80 bg-[hsl(var(--sidebar-background))] p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <div className="flex h-16 items-center border-b border-border/70 px-4">
            <BrandWordmark />
          </div>
          <SidebarNav isAdmin={isAdmin} onNavigate={() => setNavOpen(false)} />
        </SheetContent>
      </Sheet>
    </div>
  );
}