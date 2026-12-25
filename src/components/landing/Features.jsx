import {
  Activity,
  Bot,
  Clock,
  History,
  LayoutDashboard,
  Layers,
  ListChecks,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sticker,
  Users,
} from "lucide-react";

const FEATURES = [
  {
    icon: QrCode,
    title: "WhatsApp QR connection",
    body: "Generate a real Baileys QR payload, scan it from your phone and watch the session go live.",
  },
  {
    icon: Smartphone,
    title: "Phone number pairing",
    body: "Prefer no camera? Pick your country, enter the number and get a genuine 8-character pairing code.",
  },
  {
    icon: Layers,
    title: "Multiple sessions",
    body: "Run your shop, support desk and community numbers side by side with strict per-user isolation.",
  },
  {
    icon: Bot,
    title: "Bot command engine",
    body: "A curated catalogue of safe commands executed through the exact session you choose.",
  },
  {
    icon: ListChecks,
    title: "Custom bot menu",
    body: "Design the .menu your members see — categories, descriptions, image and footer — then publish it.",
  },
  {
    icon: Sticker,
    title: "Sticker creation",
    body: "Turn any replied-to photo into a WebP sticker, or convert a sticker back to an image.",
  },
  {
    icon: Users,
    title: "Group information",
    body: "Pull group details, admin lists and rules without leaving the chat or the dashboard.",
  },
  {
    icon: Clock,
    title: "Automated responses",
    body: "Welcome and goodbye messages, auto-replies and reactions — only the safe, authorised kind.",
  },
  {
    icon: Activity,
    title: "Session monitoring",
    body: "Health, uptime and reconnect history for every linked number, updated as events arrive.",
  },
  {
    icon: LayoutDashboard,
    title: "User dashboard",
    body: "Coins, sessions, executions and notifications in one calm, responsive workspace.",
  },
  {
    icon: History,
    title: "Execution history",
    body: "Every command run, who triggered it, how long it took and whether it succeeded.",
  },
  {
    icon: ShieldCheck,
    title: "Secure sessions",
    body: "Credentials stay on the persistent backend. Nothing private ever reaches the browser.",
  },
];

export default function Features() {
  return (
    <section id="features" className="relative border-t border-white/8 py-20 lg:py-28">
      <div className="mx-auto w-full max-w-7xl px-5 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-violet-300/80">Capabilities</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Everything a WhatsApp operation needs
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-white/50">
            Twelve focused tools instead of a dozen scattered scripts — connected to the same real backend that
            keeps your numbers online.
          </p>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <article
              key={title}
              className="group surface surface-hover rounded-2xl p-5"
            >
              <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-gradient-to-br from-violet-500/25 to-cyan-400/10 text-violet-200">
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <h3 className="mt-4 font-display text-[15px] font-semibold text-white">{title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-white/45">{body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}