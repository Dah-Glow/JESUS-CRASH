import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import DashboardPreview from "@/components/landing/DashboardPreview";

const PROOF = ["QR & pairing code connect", "23 built-in commands", "Multi-session isolation"];

export default function Hero() {
  return (
    <section className="relative overflow-hidden pt-32 pb-16 sm:pt-40 lg:pb-24">
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-60" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-violet-600/20 blur-[130px] animate-pulse-glow" />
      <div className="pointer-events-none absolute right-0 top-24 h-72 w-72 rounded-full bg-cyan-500/15 blur-[110px] animate-float-slow" />

      <div className="relative mx-auto w-full max-w-7xl px-5 lg:px-8">
        <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
          <div>
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55 }}
              className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-white/70 backdrop-blur"
            >
              <Sparkles className="h-3.5 w-3.5 text-violet-300" />
              Baileys-powered WhatsApp automation
              <span className="h-1 w-1 rounded-full bg-emerald-400" />
              <span className="text-emerald-300">live</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.06 }}
              className="mt-6 font-display text-[2.6rem] font-semibold leading-[1.05] tracking-[-0.03em] text-white sm:text-6xl lg:text-[4.1rem]"
            >
              Run your WhatsApp bot
              <br />
              <span className="text-gradient">from one command center.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.12 }}
              className="mt-6 max-w-xl text-[15px] leading-relaxed text-white/55 sm:text-base"
            >
              Link a number in seconds with a QR code or an 8-character pairing code. Then manage sessions,
              commands, menus and rewards — built for bot owners, group admins, local businesses and teams that
              live inside WhatsApp.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.18 }}
              className="mt-9 flex flex-col gap-3 sm:flex-row"
            >
              <Link
                to="/register"
                search={{ returnTo: "/dashboard" }}
                className="group inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-500 to-cyan-500 px-6 py-3.5 text-sm font-semibold text-white shadow-[0_24px_60px_-24px_rgba(139,92,246,0.9)] transition-transform hover:-translate-y-0.5"
              >
                Get started free
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                to="/login"
                search={{ returnTo: "/dashboard" }}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/14 bg-white/[0.03] px-6 py-3.5 text-sm font-semibold text-white/85 backdrop-blur transition-colors hover:border-white/25 hover:text-white"
              >
                Sign in
              </Link>
            </motion.div>

            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5">
              {PROOF.map((p) => (
                <span key={p} className="inline-flex items-center gap-1.5 text-[12.5px] text-white/45">
                  <Check className="h-3.5 w-3.5 text-cyan-400" /> {p}
                </span>
              ))}
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 26, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.75, delay: 0.15 }}
            className="relative"
          >
            <DashboardPreview />
            <div className="absolute -bottom-5 -left-4 hidden rounded-xl border border-white/12 bg-[#0b0916]/95 px-3.5 py-2.5 shadow-xl backdrop-blur sm:block animate-float">
              <p className="text-[10px] uppercase tracking-wider text-white/40">Pairing code</p>
              <p className="font-mono text-sm font-semibold tracking-[0.2em] text-cyan-300">7K4Q-9XZ2</p>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}