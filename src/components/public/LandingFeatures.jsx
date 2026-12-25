import {
  Coins,
  LayoutList,
  Puzzle,
  QrCode,
  Smartphone,
  Terminal,
} from "lucide-react";

const FEATURES = [
  {
    icon: QrCode,
    title: "Real pairing codes",
    body: "Link your number with the official “link with phone number” flow. The code comes from a live Baileys socket — never a placeholder.",
    tone: "text-grape",
  },
  {
    icon: Smartphone,
    title: "Always-on sessions",
    body: "One persistent socket per account with automatic reconnection after drops and restarts, so your bot keeps answering.",
    tone: "text-aqua",
  },
  {
    icon: Terminal,
    title: "Command engine",
    body: ".menu, .sticker, .photo, .ping and your own custom triggers — validated, rate-limited and logged per execution.",
    tone: "text-magenta",
  },
  {
    icon: LayoutList,
    title: "Menu builder",
    body: "Design the .menu reply with categories, colours and a published version that the bot reads straight from your dashboard.",
    tone: "text-azure",
  },
  {
    icon: Puzzle,
    title: "Plugin catalogue",
    body: "Install approved add-ons for media, utility and fun commands. Nothing runs arbitrary code from the internet.",
    tone: "text-grape",
  },
  {
    icon: Coins,
    title: "Coins & rewards",
    body: "Signup bonuses, session rewards and daily streaks, all issued server-side with duplicate protection.",
    tone: "text-warning",
  },
];

export function LandingFeatures() {
  return (
    <section id="features" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
      <div className="max-w-2xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-grape">Everything included</p>
        <h2 className="mt-3 font-heading text-3xl font-bold tracking-tight sm:text-4xl">
          Built for people running real bots
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          Connection, automation, customisation and rewards live in one workspace — no spreadsheets, no scripts to
          babysit.
        </p>
      </div>

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((feature) => (
          <article
            key={feature.title}
            className="surface surface-hover group p-5 transition-transform duration-300 hover:-translate-y-0.5"
          >
            <span className="grid h-11 w-11 place-items-center rounded-xl border border-border/70 bg-background/60">
              <feature.icon className={`h-5 w-5 ${feature.tone}`} />
            </span>
            <h3 className="mt-4 font-heading text-base font-semibold">{feature.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}