import { useState } from "react";
import { Check, Copy, Link2, Mail, Send, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";

function ShareIcon({ className }) {
  return <Share2 className={className} />;
}

export default function ReferralLinkCard({ code, clicks }) {
  const [copied, setCopied] = useState("");

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const link = `${origin}/register?ref=${code}`;
  const message = `Join me on JESUS-CRASH-V2 — the WhatsApp bot platform. Use my invite code ${code}.`;

  const copy = async (value, key) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return;
    }
    setCopied(key);
    window.setTimeout(() => setCopied(""), 1800);
  };

  const share = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "JESUS-CRASH-V2", text: message, url: link });
        return;
      } catch {
        return;
      }
    }
    copy(link, "link");
  };

  const targets = [
    { label: "WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(`${message} ${link}`)}`, icon: Send },
    { label: "Telegram", href: `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(message)}`, icon: Send },
    { label: "X", href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(message)}&url=${encodeURIComponent(link)}`, icon: ShareIcon },
    { label: "Email", href: `mailto:?subject=${encodeURIComponent("Join JESUS-CRASH-V2")}&body=${encodeURIComponent(`${message}\n\n${link}`)}`, icon: Mail },
  ];

  return (
    <div className="surface rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/35">Your referral code</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-[0.18em] text-white sm:text-3xl">{code}</p>
        </div>
        <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-white/45">
          {clicks} {clicks === 1 ? "visit" : "visits"}
        </span>
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2.5">
        <Link2 className="h-4 w-4 shrink-0 text-white/30" />
        <p className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-white/60">{link}</p>
        <button
          type="button"
          onClick={() => copy(link, "link")}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 text-white/60 transition-colors hover:text-white"
          aria-label="Copy referral link"
        >
          {copied === "link" ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button
          type="button"
          onClick={() => copy(code, "code")}
          variant="outline"
          className="w-full border-white/15 bg-white/[0.03] text-white/80 sm:w-auto"
        >
          {copied === "code" ? <Check className="mr-1.5 h-4 w-4 text-emerald-300" /> : <Copy className="mr-1.5 h-4 w-4" />}
          Copy code
        </Button>
        <Button type="button" onClick={share} className="w-full bg-gradient-to-r from-violet-600 to-cyan-500 text-white sm:w-auto">
          <Share2 className="mr-1.5 h-4 w-4" /> Share invite
        </Button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {targets.map(({ label, href, icon: Icon }) => (
          <a
            key={label}
            href={href}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5 text-[12px] text-white/65 transition-colors hover:border-violet-400/40 hover:text-white"
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </a>
        ))}
      </div>
    </div>
  );
}