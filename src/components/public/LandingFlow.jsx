import { Check, Lock, Server, UserCheck } from "lucide-react";

const STEPS = [
  {
    step: "01",
    title: "Create your account",
    body: "Sign up with email or Google. Your wallet and workspace are created instantly.",
  },
  {
    step: "02",
    title: "Link your number",
    body: "Pick your country, enter the number, and type the pairing code into WhatsApp → Linked devices.",
  },
  {
    step: "03",
    title: "Run your bot",
    body: "Commands answer automatically while the session stays connected — even when your laptop is off.",
  },
];

const SAFETY = [
  { icon: Lock, text: "WhatsApp credentials are stored on the session host only — never in the app database or public storage." },
  { icon: UserCheck, text: "Every socket belongs to exactly one account, so one user can never read another's messages." },
  { icon: Server, text: "Dashboard actions are authorised server-side; the shared backend key never reaches the browser." },
];

export function LandingFlow() {
  return (
    <>
      <section id="how-it-works" className="border-y border-border/70 bg-card/30">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-aqua">How it works</p>
            <h2 className="mt-3 font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              Live in three steps
            </h2>
          </div>
          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {STEPS.map((item) => (
              <li key={item.step} className="surface p-5">
                <span className="font-heading text-2xl font-bold text-grape/70">{item.step}</span>
                <h3 className="mt-3 font-heading text-base font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="security" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-magenta">Security</p>
            <h2 className="mt-3 font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              Your session stays yours
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Isolation is the default, not a setting. Each account gets its own auth folder on the session host, its
              own socket, and its own row of data protected by access rules.
            </p>
          </div>
          <ul className="space-y-3">
            {SAFETY.map((item) => (
              <li key={item.text} className="surface flex items-start gap-3 p-4">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-success/15 text-success">
                  <item.icon className="h-4 w-4" />
                </span>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.text}</p>
              </li>
            ))}
            <li className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
              <Check className="h-3.5 w-3.5 text-success" /> Disconnecting wipes the stored credentials immediately.
            </li>
          </ul>
        </div>
      </section>
    </>
  );
}