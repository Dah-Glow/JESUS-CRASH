import { createFileRoute } from "@tanstack/react-router";
import LandingNav from "@/components/landing/LandingNav";
import Hero from "@/components/landing/Hero";
import Features from "@/components/landing/Features";
import HowItWorks from "@/components/landing/HowItWorks";
import DashboardPreview from "@/components/landing/DashboardPreview";
import Security from "@/components/landing/Security";
import Faq from "@/components/landing/Faq";
import FooterCta from "@/components/landing/FooterCta";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "JESUS-CRASH-V2 — WhatsApp Bot Management Platform" },
      {
        name: "description",
        content:
          "Connect WhatsApp by QR code or pairing code, run 23 safe commands, design your bot menu and monitor every session from one premium dashboard.",
      },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-[#05040a] text-white">
      <LandingNav />
      <main>
        <Hero />
        <Features />
        <HowItWorks />

        <section className="relative overflow-hidden border-t border-white/8 py-20 lg:py-24">
          <div className="mx-auto w-full max-w-7xl px-5 lg:px-8">
            <div className="grid items-center gap-12 lg:grid-cols-[0.85fr_1.15fr]">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-300/80">Platform overview</p>
                <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                  One calm control room for every number
                </h2>
                <p className="mt-4 text-[15px] leading-relaxed text-white/50">
                  Sessions, commands, menus and rewards live together instead of across five browser tabs and a
                  notes file. New here? Start with one number — the dashboard grows with you.
                </p>
                <ul className="mt-6 space-y-3">
                  {[
                    "Live connection status for each linked number",
                    "Published menu served by the bot itself",
                    "Coin wallet with server-validated rewards",
                    "Activity and error history you can actually read",
                  ].map((t) => (
                    <li key={t} className="flex items-start gap-2.5 text-[13.5px] text-white/60">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gradient-to-r from-violet-400 to-cyan-400" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
              <DashboardPreview className="lg:pl-4" />
            </div>
          </div>
        </section>

        <Security />
        <Faq />
        <FooterCta />
      </main>
    </div>
  );
}