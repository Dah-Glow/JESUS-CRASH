import { useState } from "react";
import { Check, Copy, Loader2, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCountdown, formatRemaining } from "@/components/connect/useCountdown";

export default function PairingCodePanel({ code, expiresAt, phone, onRegenerate, onCancel, busy }) {
  const remaining = useCountdown(expiresAt);
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("Code copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Copy failed — select the code manually.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted-foreground">
          Enter this code in WhatsApp{phone ? ` for +${phone}` : ""}
        </p>
        <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
          {code ? (remaining > 0 ? `Expires in ${formatRemaining(remaining)}` : "Expired") : "Generating code…"}
        </span>
      </div>

      <div className="glow-ring rounded-2xl border border-grape/30 bg-gradient-to-br from-grape/15 via-magenta/10 to-aqua/10 px-4 py-8 text-center">
        {code ? (
          <p className="font-mono text-3xl font-bold tracking-[0.3em] text-foreground sm:text-4xl">{code}</p>
        ) : (
          <div className="flex items-center justify-center gap-3 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-sm">Asking WhatsApp for a code…</span>
          </div>
        )}
      </div>

      <ol className="space-y-2 rounded-xl border border-border/70 bg-background/40 p-4 text-sm text-muted-foreground">
        <li>1. Open WhatsApp on your phone.</li>
        <li>2. Go to Linked Devices → Link a Device.</li>
        <li>3. Choose Link with phone number instead.</li>
        <li>4. Type the 8-character code shown above.</li>
      </ol>

      <div className="flex flex-wrap gap-3">
        <Button className="btn-gradient" onClick={copy} disabled={!code}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          Copy code
        </Button>
        <Button variant="outline" onClick={onRegenerate} disabled={busy !== ""}>
          {busy === "start" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          New code
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy !== ""}>
          {busy === "cancel" ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
          Cancel
        </Button>
      </div>
    </div>
  );
}