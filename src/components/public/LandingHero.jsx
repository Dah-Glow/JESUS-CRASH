import { Link } from "@tanstack/react-router";
import { ArrowRight, Coins, QrCode, Sparkles, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";

const PROOF = [
  { label: "Isolated sessions", value: "One socket per user" },
  { label: "Real pairing", value: "Baileys, no fakes" },
  { label: "Coin rewards", value: "Earn on connect" },
];

const TILES = [
  { label: "Coin balance", value: "1,250", icon: Coins, tone: "text-grape" },
  { label: "Session", value: "Connected", icon: QrCode, tone: "text-success" },
  { label: "Commands", value: "8,431", icon: Terminal, tone: "text-magenta" },
  { label: "Uptime", value: "24h", icon: Sparkles, tone: "text-aqua" },
];

export function LandingHero() {
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-30" aria-hidden="true" />
      <div className="relative mx-auto w-full max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pb-20 sm:pt-20">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-grape/30 bg-grape/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-grape">
            <span className="h-1.5 w-1.5 rounded-full bg-success animate-pulse-dot" />
            Real WhatsApp sessions · always on
          </span>

          <h1 className="mt-6 font-heading text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
            Every WhatsApp bot you run, <span className="gradient-text">in one command center</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Jesus Crash V2 links your own number with a real WhatsApp pairing code, keeps the session alive 24/7, and
            gives you a dashboard for commands, menus, plugins and coin rewards.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="btn-gradient h-12 w-full gap-2 border-0 px-7 text-sm sm:w-auto">
              <Link to="/register" search={{ returnTo: "/dashboard" }}>
                Get started free <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 w-full px-7 text-sm sm:w-auto">
              <Link to="/login" search={{ returnTo: "/dashboard" }}>
                Sign in
              </Link>
            </Button>
          </div>

          <dl className="mx-auto mt-10 grid max-w-2xl grid-cols-1 gap-3 sm:grid-cols-3">
            {PROOF.map((item) => (
              <div key={item.label} className="rounded-xl border border-border/70 bg-card/50 px-4 py-3 text-left">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  {item.label}
                </dt>
                <dd className="mt-1 text-sm font-medium text-foreground">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Product preview — decorative dashboard mock, no real user data */}
        <div className="relative mx-auto mt-14 max-w-4xl">
          <div className="absolute -inset-x-6 -top-6 bottom-6 rounded-[2rem] bg-gradient-to-r from-grape/20 via-magenta/10 to-aqua/20 blur-2xl" aria-hidden="true" />
          <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-card/90 shadow-2xl backdrop-blur">
            <div className="flex items-center gap-2 border-b border-border/70 px-4 py-3">
              <span className="h-2.5 w-2.5 rounded-full bg-destructive/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-warning/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
              <span className="ml-3 text-[11px] text-muted-foreground">jesus-crash-v2 · dashboard</span>
            </div>
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 sm:p-5">
              {TILES.map((tile) => (
                <div key={tile.label} className="rounded-xl border border-border/70 bg-background/60 p-3">
                  <tile.icon className={`h-4 w-4 ${tile.tone}`} />
                  <p className="mt-2 font-heading text-lg font-bold">{tile.value}</p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{tile.label}</p>
                </div>
              ))}
            </div>
            <div className="space-y-2 border-t border-border/70 p-4 sm:p-5">
              {[
                { cmd: ".menu", reply: "Sent the published menu", tone: "text-success" },
                { cmd: ".sticker", reply: "Image converted to sticker", tone: "text-aqua" },
                { cmd: ".ping", reply: "Pong · 41 ms", tone: "text-grape" },
              ].map((row) => (
                <div
                  key={row.cmd}
                  className="flex items-center justify-between rounded-lg border border-border/60 bg-background/40 px-3 py-2 text-xs"
                >
                  <span className="font-mono text-foreground">{row.cmd}</span>
                  <span className={row.tone}>{row.reply}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}