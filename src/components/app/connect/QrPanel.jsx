import { useEffect, useState } from "react";
import { Check, Clock, Loader2, QrCode, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/app/ui-bits";
import { fmtCountdown } from "@/lib/format";

export default function QrPanel({ qr, expiresAt, status, busy, onRefresh, onConnect, configured }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const remaining = expiresAt ? new Date(expiresAt).getTime() - now : 0;
  const expired = expiresAt ? remaining <= 0 : false;

  return (
    <div className="grid gap-5 sm:grid-cols-[auto_1fr] sm:items-start">
      <div className="mx-auto grid h-56 w-56 place-items-center rounded-2xl border border-white/10 bg-white p-3 shadow-[0_20px_60px_-30px_rgba(139,92,246,0.8)] sm:mx-0">
        {qr ? (
          <img src={qr} alt="WhatsApp QR code" className="h-full w-full rounded-lg object-contain" />
        ) : (
          <div className="flex flex-col items-center gap-2 text-[#0a0714]/60">
            {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <QrCode className="h-8 w-8" />}
            <p className="text-center text-[11px] font-medium leading-snug">
              {busy ? "Generating a live QR…" : "No QR code yet"}
            </p>
          </div>
        )}
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={status} />
          {expiresAt && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-[10.5px] text-white/55">
              <Clock className="h-3 w-3" /> {expired ? "expired" : `${fmtCountdown(remaining)} left`}
            </span>
          )}
        </div>

        <ol className="mt-4 space-y-2.5">
          {[
            "Open WhatsApp on your phone",
            "Go to Settings → Linked devices",
            "Tap Link a device and scan this code",
          ].map((step, i) => (
            <li key={step} className="flex items-start gap-2.5 text-[12.5px] text-white/55">
              <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-white/8 text-[9px] font-semibold text-white/60">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={onConnect}
            disabled={!configured || busy}
            className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white"
          >
            {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <QrCode className="mr-1.5 h-3.5 w-3.5" />}
            {qr ? "New QR session" : "Generate QR code"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onRefresh}
            disabled={!qr || busy}
            className="border-white/12 bg-white/[0.03] text-white/70 hover:text-white"
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh code
          </Button>
        </div>

        {status === "connected" && (
          <p className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200">
            <Check className="h-3.5 w-3.5" /> Linked. A confirmation message was sent to your WhatsApp and the bot is now
            live.
          </p>
        )}
      </div>
    </div>
  );
}