import { useEffect, useState } from "react";
import { Check, Clock, Copy, Loader2, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusPill } from "@/components/app/ui-bits";
import { fmtCountdown } from "@/lib/format";

const COUNTRIES = [
  { code: "US", dial: "1", name: "United States" },
  { code: "CA", dial: "1", name: "Canada" },
  { code: "GB", dial: "44", name: "United Kingdom" },
  { code: "HT", dial: "509", name: "Haiti" },
  { code: "FR", dial: "33", name: "France" },
  { code: "DE", dial: "49", name: "Germany" },
  { code: "NG", dial: "234", name: "Nigeria" },
  { code: "GH", dial: "233", name: "Ghana" },
  { code: "ZA", dial: "27", name: "South Africa" },
  { code: "KE", dial: "254", name: "Kenya" },
  { code: "IN", dial: "91", name: "India" },
  { code: "BR", dial: "55", name: "Brazil" },
  { code: "MX", dial: "52", name: "Mexico" },
  { code: "AE", dial: "971", name: "United Arab Emirates" },
  { code: "PH", dial: "63", name: "Philippines" },
  { code: "ID", dial: "62", name: "Indonesia" },
  { code: "PK", dial: "92", name: "Pakistan" },
  { code: "VN", dial: "84", name: "Vietnam" },
];

export default function PairingPanel({ code, phone, expiresAt, status, busy, configured, onRequest, onRetry }) {
  const [dial, setDial] = useState("1");
  const [number, setNumber] = useState("");
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const remaining = expiresAt ? new Date(expiresAt).getTime() - now : 0;
  const expired = expiresAt ? remaining <= 0 : false;

  const submit = () => {
    const digits = number.replace(/\D/g, "").replace(/^0+/, "");
    if (digits.length < 6) return;
    onRequest(`${dial}${digits}`);
  };

  const copy = async () => {
    if (!code) return;
    await navigator.clipboard.writeText(code.replace(/-/g, ""));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-[190px_1fr_auto] sm:items-end">
        <div>
          <Label className="text-[11px] uppercase tracking-wider text-white/40">Country</Label>
          <Select value={dial} onValueChange={setDial}>
            <SelectTrigger className="mt-1.5 border-white/12 bg-white/[0.03] text-white/85">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-64 border-white/10 bg-[#0b0916]">
              {COUNTRIES.map((c) => (
                <SelectItem key={`${c.code}-${c.dial}`} value={c.dial} className="text-white/80 focus:bg-white/5">
                  {c.name} (+{c.dial})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-[11px] uppercase tracking-wider text-white/40">WhatsApp number</Label>
          <Input
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="555 123 4567"
            inputMode="tel"
            className="mt-1.5 border-white/12 bg-white/[0.03] text-white placeholder:text-white/25"
          />
        </div>
        <Button
          onClick={submit}
          disabled={!configured || busy || number.replace(/\D/g, "").length < 6}
          className="h-10 bg-gradient-to-r from-violet-600 to-cyan-500 text-white"
        >
          {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Phone className="mr-1.5 h-4 w-4" />}
          Get code
        </Button>
      </div>
      <p className="text-[11px] text-white/30">
        Enter the number without the country code — we add +{dial} automatically. Use the number WhatsApp is
        registered to.
      </p>

      {!code && status === "waiting_pairing" && (
        <p className="flex items-center gap-2 text-[12px] text-white/45">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Requesting a pairing code from WhatsApp…
        </p>
      )}

      {code && (
        <div className="rounded-2xl border border-violet-400/25 bg-gradient-to-br from-violet-600/12 to-cyan-500/8 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] uppercase tracking-wider text-white/45">Your pairing code</p>
            <div className="flex items-center gap-2">
              <StatusPill status={status} />
              {expiresAt && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-[10.5px] text-white/55">
                  <Clock className="h-3 w-3" /> {expired ? "expired" : fmtCountdown(remaining)}
                </span>
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="font-mono text-3xl font-semibold tracking-[0.25em] text-white">{code}</p>
            <Button size="sm" variant="outline" onClick={copy} className="border-white/15 bg-white/5 text-white/80">
              {copied ? <Check className="mr-1.5 h-3.5 w-3.5" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy"}
            </Button>
            <Button size="sm" variant="outline" onClick={onRetry} disabled={busy} className="border-white/15 bg-white/5 text-white/80">
              <Loader2 className={busy ? "mr-1.5 h-3.5 w-3.5 animate-spin" : "hidden"} /> Retry
            </Button>
          </div>

          <ol className="mt-4 space-y-1.5 text-[12px] text-white/50">
            <li>1. Open WhatsApp → Settings → Linked devices</li>
            <li>2. Tap “Link with phone number instead”</li>
            <li>3. Type the code above</li>
          </ol>
        </div>
      )}

      {status === "connected" && (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200">
          <Check className="h-3.5 w-3.5" /> Linked{phone ? ` as ${phone}` : ""}. A confirmation message was sent to your
          WhatsApp and the bot is now live.
        </p>
      )}
    </div>
  );
}