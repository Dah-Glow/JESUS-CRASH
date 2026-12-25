import { Fingerprint, KeyRound, Lock, ServerCog } from "lucide-react";

const POINTS = [
  {
    icon: Lock,
    title: "Credentials stay server-side",
    body: "WhatsApp auth files live on the persistent backend. The browser only ever receives status, never keys.",
  },
  {
    icon: Fingerprint,
    title: "Strict per-user isolation",
    body: "Sessions, coins, commands and logs are scoped to the account that owns them — enforced in the database.",
  },
  {
    icon: KeyRound,
    title: "Server-to-server authentication",
    body: "Dashboard and backend talk over a signed shared secret. No tokens are exposed in frontend code.",
  },
  {
    icon: ServerCog,
    title: "Safe automation only",
    body: "A fixed, reviewed command catalogue. No arbitrary JavaScript, no flooding, no disruptive tools.",
  },
];

export default function Security() {
  return (
    <section id="security" className="relative border-t border-white/8 py-20 lg:py-28">
      <div className="mx-auto w-full max-w-7xl px-5 lg:px-8">
        <div className="grid items-start gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">Security</p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Built like infrastructure, not a script
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-white/50">
              Linking a number means handing over access to real conversations. We treat that with the care it
              deserves: isolated storage, scoped access and audited actions.
            </p>

            <div className="mt-8 rounded-2xl border border-white/10 bg-gradient-to-br from-violet-600/12 via-transparent to-cyan-500/10 p-5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Always on
              </div>
              <p className="mt-2 font-display text-lg font-semibold text-white">Persistent session storage</p>
              <p className="mt-1 text-[13px] leading-relaxed text-white/45">
                Numbers stay linked across restarts and redeploys, with automatic reconnection when WhatsApp
                drops the socket.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {POINTS.map(({ icon: Icon, title, body }) => (
              <div key={title} className="surface surface-hover rounded-2xl p-5">
                <span className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-white/5 text-cyan-300">
                  <Icon className="h-4 w-4" />
                </span>
                <h3 className="mt-4 font-display text-[14px] font-semibold text-white">{title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/45">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}