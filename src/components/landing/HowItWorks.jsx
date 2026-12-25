import { Link } from "@tanstack/react-router";
import { ArrowRight, Link2, QrCode, UserPlus } from "lucide-react";

const STEPS = [
  {
    icon: UserPlus,
    step: "01",
    title: "Create your account",
    body: "Sign up with email or Google. Every account gets its own workspace, wallet and 200 welcome coins.",
  },
  {
    icon: QrCode,
    step: "02",
    title: "Connect your WhatsApp",
    body: "Scan a live QR code or request a pairing code for your number. Credentials are stored on the backend, never the browser.",
  },
  {
    icon: Link2,
    step: "03",
    title: "Run the bot",
    body: "Publish your menu, enable commands and follow executions, health and coins from your dashboard.",
  },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="relative border-t border-white/8 py-20 lg:py-28">
      <div className="pointer-events-none absolute left-1/2 top-10 h-64 w-[600px] -translate-x-1/2 rounded-full bg-violet-600/10 blur-[120px]" />
      <div className="relative mx-auto w-full max-w-7xl px-5 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-300/80">How it works</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Three steps to a live bot
          </h2>
          <p className="mt-4 text-[15px] text-white/50">
            No servers to configure, no terminal commands. Just your number and a few clicks.
          </p>
        </div>

        <div className="relative mt-14 grid gap-5 md:grid-cols-3">
          <div className="pointer-events-none absolute left-[16%] right-[16%] top-[52px] hidden h-px bg-gradient-to-r from-transparent via-violet-400/40 to-transparent md:block" />
          {STEPS.map(({ icon: Icon, step, title, body }) => (
            <div key={step} className="relative surface rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-cyan-500 text-white shadow-[0_16px_40px_-18px_rgba(139,92,246,0.9)]">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="font-display text-2xl font-semibold text-white/10">{step}</span>
              </div>
              <h3 className="mt-5 font-display text-base font-semibold text-white">{title}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-white/45">{body}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 flex justify-center">
          <Link
            to="/register"
            className="group inline-flex items-center gap-2 rounded-xl border border-white/14 bg-white/[0.03] px-5 py-3 text-sm font-semibold text-white/85 transition-colors hover:border-violet-400/50 hover:text-white"
          >
            Start with a free account
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}