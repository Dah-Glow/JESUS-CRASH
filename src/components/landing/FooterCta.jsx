import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import Brand from "@/components/landing/Brand";

export default function FooterCta() {
  return (
    <>
      <section className="relative border-t border-white/8 py-20">
        <div className="mx-auto w-full max-w-5xl px-5 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-white/12 bg-gradient-to-br from-violet-700/25 via-[#0b0817] to-cyan-600/20 p-8 text-center sm:p-14">
            <div className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[520px] -translate-x-1/2 rounded-full bg-violet-500/30 blur-[100px]" />
            <div className="relative">
              <h2 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Grow a bot community people stay in
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-white/55">
                Publish a menu that feels designed, answer instantly, and keep every number healthy — all from
                one dashboard.
              </p>
              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <Link
                  to="/register"
                  search={{ returnTo: "/dashboard" }}
                  className="group inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-[#0a0714] transition-transform hover:-translate-y-0.5"
                >
                  Create your account
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link
                  to="/login"
                  search={{ returnTo: "/dashboard" }}
                  className="inline-flex items-center justify-center rounded-xl border border-white/18 px-6 py-3.5 text-sm font-semibold text-white/85 transition-colors hover:border-white/35 hover:text-white"
                >
                  I already have an account
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/8 py-12">
        <div className="mx-auto w-full max-w-7xl px-5 lg:px-8">
          <div className="flex flex-col justify-between gap-8 sm:flex-row">
            <div className="max-w-xs">
              <Brand />
              <p className="mt-3 text-[12.5px] leading-relaxed text-white/40">
                A WhatsApp bot management platform for bot owners, community admins, local businesses and teams.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/35">Product</p>
                <div className="mt-3 space-y-2 text-[13px]">
                  <a href="#features" className="block text-white/55 hover:text-white">Features</a>
                  <a href="#how-it-works" className="block text-white/55 hover:text-white">How it works</a>
                  <a href="#security" className="block text-white/55 hover:text-white">Security</a>
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/35">Account</p>
                <div className="mt-3 space-y-2 text-[13px]">
                  <Link to="/login" className="block text-white/55 hover:text-white">Sign in</Link>
                  <Link to="/register" className="block text-white/55 hover:text-white">Create account</Link>
                  <Link to="/forgot-password" className="block text-white/55 hover:text-white">Reset password</Link>
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/35">Support</p>
                <div className="mt-3 space-y-2 text-[13px]">
                  <a href="#faq" className="block text-white/55 hover:text-white">FAQ</a>
                  <Link to="/help" className="block text-white/55 hover:text-white">Help center</Link>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/8 pt-6 text-[11.5px] text-white/30 sm:flex-row">
            <p>© {new Date().getFullYear()} JESUS-CRASH-V2. Independent WhatsApp automation platform.</p>
            <p>Not affiliated with WhatsApp or Meta.</p>
          </div>
        </div>
      </footer>
    </>
  );
}