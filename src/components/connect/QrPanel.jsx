import { Loader2, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCountdown, formatRemaining } from "@/components/connect/useCountdown";

export default function QrPanel({ qrImage, expiresAt, onRefresh, onCancel, busy }) {
  const remaining = useCountdown(expiresAt);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted-foreground">Scan this code with WhatsApp</p>
        <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
          {remaining > 0 ? `Expires in ${formatRemaining(remaining)}` : "Refreshing code…"}
        </span>
      </div>

      <div className="glow-ring mx-auto w-fit rounded-2xl bg-white p-3">
        {qrImage ? (
          <img src={qrImage} alt="WhatsApp login QR code" width={224} height={224} className="h-56 w-56" />
        ) : (
          <div className="grid h-56 w-56 place-items-center">
            <Loader2 className="h-7 w-7 animate-spin text-slate-500" />
          </div>
        )}
      </div>

      <ol className="space-y-2 rounded-xl border border-border/70 bg-background/40 p-4 text-sm text-muted-foreground">
        <li>1. Open WhatsApp on your phone.</li>
        <li>2. Go to Settings (or the menu) and open Linked Devices.</li>
        <li>3. Select Link a Device.</li>
        <li>4. Point your phone at the code above.</li>
      </ol>

      <div className="flex flex-wrap gap-3">
        <Button className="btn-gradient" onClick={onRefresh} disabled={busy !== ""}>
          {busy === "qr" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Refresh QR code
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy !== ""}>
          {busy === "cancel" ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
          Cancel
        </Button>
      </div>
    </div>
  );
}