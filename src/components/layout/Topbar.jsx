import { Link, useRouterState } from "@tanstack/react-router";
import { Bell, ChevronDown, Coins, LogOut, Menu, Settings, ShieldCheck, User } from "lucide-react";
import { navLabelFor } from "@/components/layout/navConfig";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/AuthContext";

function initials(name, email) {
  const source = (name || email || "JC").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export function Topbar({ onOpenNav, coinBalance, unreadCount = 0 }) {
  const { user, logout } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isAdmin = user?.role === "admin";

  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/75 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={onOpenNav}
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </Button>

        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-base font-semibold sm:text-lg">{navLabelFor(pathname)}</p>
          <p className="hidden truncate text-xs text-muted-foreground sm:block">Jesus Crash V2 control center</p>
        </div>

        <Link
          to="/wallet"
          className="group hidden items-center gap-2 rounded-full border border-grape/30 bg-grape/10 px-3 py-1.5 text-sm font-semibold text-foreground transition hover:border-grape/60 hover:bg-grape/20 sm:flex"
        >
          <Coins className="h-4 w-4 text-grape" />
          <span className="tabular-nums">{typeof coinBalance === "number" ? coinBalance.toLocaleString("en-US") : "—"}</span>
          <span className="text-xs font-normal text-muted-foreground">coins</span>
        </Link>

        <Button asChild variant="ghost" size="icon" className="relative">
          <Link to="/notifications" aria-label="Notifications">
            <Bell className="h-[18px] w-[18px]" />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-magenta px-1 text-[10px] font-bold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </Link>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 rounded-full border border-border/80 bg-card/70 py-1 pl-1 pr-2 transition hover:border-grape/50"
            >
              <Avatar className="h-8 w-8 ring-1 ring-grape/40">
                <AvatarImage src={user?.avatar_url || undefined} alt="" />
                <AvatarFallback className="bg-gradient-to-br from-grape to-magenta text-xs font-bold text-white">
                  {initials(user?.full_name, user?.email)}
                </AvatarFallback>
              </Avatar>
              <span className="hidden max-w-[9rem] truncate text-sm font-medium sm:block">
                {user?.full_name || user?.email?.split("@")[0] || "Account"}
              </span>
              <ChevronDown className="hidden h-3.5 w-3.5 text-muted-foreground sm:block" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">
              {user?.email || "Signed in"}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/profile">
                <User className="mr-2 h-4 w-4" /> My Profile
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/settings">
                <Settings className="mr-2 h-4 w-4" /> Bot Settings
              </Link>
            </DropdownMenuItem>
            {isAdmin && (
              <DropdownMenuItem asChild>
                <Link to="/admin">
                  <ShieldCheck className="mr-2 h-4 w-4" /> Admin Console
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => logout()} className="text-destructive focus:text-destructive">
              <LogOut className="mr-2 h-4 w-4" /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}