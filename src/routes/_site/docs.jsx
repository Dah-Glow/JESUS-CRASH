import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_site/docs")({
  head: () => ({
    meta: [
      { title: "Documentation · Jesus Crash V2" },
      {
        name: "description",
        content: "Quick start, built-in commands, session states and pairing troubleshooting for Jesus Crash V2.",
      },
    ],
  }),
  component: DocsPage,
});

const QUICK_START = [
  "Create an account and open the dashboard.",
  "Go to Connect WhatsApp, pick your country and enter the number without the leading zero.",
  "Type the code shown into WhatsApp → Settings → Linked devices → Link with phone number.",
  "The dashboard flips to Connected on its own and your commands start answering.",
];

const COMMANDS = [
  { cmd: ".menu", what: "Sends the menu you published in the Menu Editor." },
  { cmd: ".alive", what: "Confirms the bot is online and shows uptime." },
  { cmd: ".ping", what: "Round-trip latency check." },
  { cmd: ".owner", what: "Shows the owner name from Bot Settings." },
  { cmd: ".info", what: "Bot name, prefix, mode and timezone." },
  { cmd: ".time", what: "Current time in your configured timezone." },
  { cmd: ".sticker", what: "Reply to an image to convert it into a sticker." },
  { cmd: ".photo", what: "Reply to a sticker to convert it back to an image." },
  { cmd: ".help", what: "Lists commands available to the sender." },
];

const STATES = [
  { state: "pending", what: "A pairing code was issued and is waiting to be typed into WhatsApp." },
  { state: "connecting", what: "The socket is opening or reconnecting after a drop." },
  { state: "connected", what: "The number is linked and commands are being handled." },
  { state: "disconnected", what: "The device was unlinked or you disconnected it. Credentials are wiped." },
  { state: "error", what: "Something failed — the message on the session card explains what." },
];

export function DocsPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-14 sm:px-6 sm:py-20">
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-grape">Documentation</p>
      <h1 className="mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl">Get your bot online</h1>
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
        Everything you need to link a number, understand the session states and fix a code that WhatsApp refuses.
      </p>

      <section className="mt-12">
        <h2 className="font-heading text-2xl font-bold tracking-tight">Quick start</h2>
        <ol className="mt-4 space-y-3">
          {QUICK_START.map((step, index) => (
            <li key={step} className="surface flex items-start gap-3 p-4">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-grape/15 text-xs font-bold text-grape">
                {index + 1}
              </span>
              <p className="text-sm leading-relaxed text-muted-foreground">{step}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12">
        <h2 className="font-heading text-2xl font-bold tracking-tight">Built-in commands</h2>
        <div className="surface mt-4 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border/70 bg-background/40">
              <tr>
                <th className="px-4 py-3 font-semibold">Command</th>
                <th className="px-4 py-3 font-semibold">What it does</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {COMMANDS.map((row) => (
                <tr key={row.cmd}>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-grape">{row.cmd}</td>
                  <td className="px-4 py-3 text-muted-foreground">{row.what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-12">
        <h2 className="font-heading text-2xl font-bold tracking-tight">Session states</h2>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          {STATES.map((row) => (
            <div key={row.state} className="surface p-4">
              <dt className="font-mono text-xs uppercase tracking-[0.12em] text-aqua">{row.state}</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{row.what}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-12">
        <h2 className="font-heading text-2xl font-bold tracking-tight">“Couldn’t link device”</h2>
        <div className="mt-4 rounded-xl border border-warning/40 bg-warning/10 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-warning">
            <AlertTriangle className="h-4 w-4" /> Check these in order
          </p>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            {[
              "Select the right country first, then type the number without the leading zero.",
              "Do not add the country code to the number field — the country selector already adds it.",
              "Use the newest code: regenerating invalidates the previous one.",
              "A code expires after 20 minutes; if the timer ran out, press Regenerate.",
              "If the phone shows “check your connection”, retry once the dashboard status is pending again.",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="mt-12 flex flex-col gap-3 sm:flex-row">
        <Button asChild className="btn-gradient h-11 gap-2 border-0 px-6">
          <Link to="/register" search={{ returnTo: "/dashboard" }}>
            Create an account <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-11 px-6">
          <Link to="/features">See all features</Link>
        </Button>
      </div>
    </div>
  );
}