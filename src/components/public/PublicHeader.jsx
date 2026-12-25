import { Link } from "@tanstack/react-router";
import { Menu, X, Zap } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";

const LINKS = [
  { label: "Features", to: "/features" },
  { label: "Documentation", to: "/docs" },
];

export function PublicHeader() {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5" aria-label="Jesus Crash V2 home">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-grape via-magenta to-aqua text-white shadow-lg shadow-grape/30">
            <Zap className="h-4 w-4" />
          </span>
          <span className="font-heading text-sm font-bold tracking-tight sm:text-base">
            JESUS CRASH <span className="text-grape">V2</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              activeProps={{ className: "text-foreground" }}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {isLoadingAuth ? (
            <span className="h-9 w-24" />
          ) : isAuthenticated ? (
            <Button asChild className="btn-gradient h-9 gap-2 border-0">
              <Link to="/dashboard">Open dashboard</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" className="h-9">
                <Link to="/login" search={{ returnTo: "/dashboard" }}>
                  Sign in
                </Link>
              </Button>
              <Button asChild className="btn-gradient h-9 border-0">
                <Link to="/register" search={{ returnTo: "/dashboard" }}>
                  Get started
                </Link>
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="grid h-10 w-10 place-items-center rounded-lg border border-border text-muted-foreground md:hidden"
          aria-label="Toggle menu"
        >
          {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-border/70 bg-background/95 px-4 pb-4 pt-2 md:hidden">
          <nav className="flex flex-col">
            {LINKS.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-3 flex flex-col gap-2">
            {isAuthenticated ? (
              <Button asChild className="btn-gradient h-10 border-0">
                <Link to="/dashboard">Open dashboard</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="outline" className="h-10">
                  <Link to="/login" search={{ returnTo: "/dashboard" }}>
                    Sign in
                  </Link>
                </Button>
                <Button asChild className="btn-gradient h-10 border-0">
                  <Link to="/register" search={{ returnTo: "/dashboard" }}>
                    Get started
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
