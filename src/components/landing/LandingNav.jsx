import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Menu as MenuIcon, X, ArrowRight } from "lucide-react";
import Brand from "@/components/landing/Brand";

const LINKS = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Security", href: "#security" },
  { label: "FAQ", href: "#faq" },
];

export default function LandingNav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled ? "border-b border-white/10 bg-[#05040a]/80 backdrop-blur-xl" : "border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-5 lg:px-8">
        <Brand />

        <nav className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-lg px-3.5 py-2 text-sm text-white/65 transition-colors hover:bg-white/5 hover:text-white"
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <Link
            to="/login"
            search={{ returnTo: "/dashboard" }}
            className="rounded-xl px-4 py-2 text-sm font-medium text-white/75 transition-colors hover:text-white"
          >
            Sign in
          </Link>
          <Link
            to="/register"
            search={{ returnTo: "/dashboard" }}
            className="group inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#0a0714] transition-transform hover:-translate-y-0.5"
          >
            Get started
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle navigation"
          className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/5 text-white md:hidden"
        >
          {open ? <X className="h-4.5 w-4.5" /> : <MenuIcon className="h-4.5 w-4.5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-white/10 bg-[#07060f]/95 px-5 pb-5 pt-3 backdrop-blur-xl md:hidden">
          <div className="flex flex-col">
            {LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm text-white/70 hover:bg-white/5 hover:text-white"
              >
                {l.label}
              </a>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <Link
              to="/login"
              search={{ returnTo: "/dashboard" }}
              className="flex-1 rounded-xl border border-white/12 px-4 py-2.5 text-center text-sm font-medium text-white"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              search={{ returnTo: "/dashboard" }}
              className="flex-1 rounded-xl bg-white px-4 py-2.5 text-center text-sm font-semibold text-[#0a0714]"
            >
              Get started
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}