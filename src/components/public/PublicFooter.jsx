import { Link } from "@tanstack/react-router";
import { Github, ShieldCheck, Zap } from "lucide-react";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Features", to: "/features" },
      { label: "Documentation", to: "/docs" },
      { label: "Security", to: "/features" },
    ],
  },
  {
    title: "Platform",
    links: [
      { label: "WhatsApp sessions", to: "/features" },
      { label: "Command engine", to: "/features" },
      { label: "Menu builder", to: "/features" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Sign in", to: "/login" },
      { label: "Create account", to: "/register" },
    ],
  },
];

export function PublicFooter() {
  return (
    <footer className="mt-auto border-t border-border/70 bg-card/40">
      <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-grape via-magenta to-aqua text-white">
                <Zap className="h-4 w-4" />
              </span>
              <span className="font-heading text-sm font-bold">
                JESUS CRASH <span className="text-grape">V2</span>
              </span>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
              Multi-user WhatsApp automation. Real Baileys sessions, isolated per account, managed from one premium
              dashboard.
            </p>
            <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-success" /> Sessions isolated per user
            </p>
          </div>

          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                {column.title}
              </h3>
              <ul className="mt-3 space-y-2">
                {column.links.map((link) => (
                  <li key={`${column.title}-${link.label}`}>
                    <Link
                      to={link.to}
                      className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-border/70 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Jesus Crash V2. All rights reserved.</p>
          <a
            href="https://github.com/Dah-Glow/JESUS-CRASH"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
          >
            <Github className="h-3.5 w-3.5" /> Source on GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
