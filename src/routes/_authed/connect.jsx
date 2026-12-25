import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  Plug,
  Power,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusPill } from "@/components/common/StatusPill";
import CountrySelect from "@/components/connect/CountrySelect";
import { COUNTRIES } from "@/lib/countries";
import {
  cancelPairing,
  disconnectSession,
  getSessionOverview,
  reconnectSession,
  refreshSessionStatus,
  requestPairing,
} from "@/lib/fns/sessions";

export const Route = createFileRoute("/_authed/connect")({
  ssr: false,
  loader: () => getSessionOverview(),
  head: () => ({ meta: [{ title: "Connect WhatsApp" }] }),
  component: ConnectPage,
});

function useCountdown(expiresAt) {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!expiresAt) {
      setRemaining(0);
      return;
    }
    const tick = () => setRemaining(Math.max(0, new Date(expiresAt).getTime() - Date.now()));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return remaining;
}

function ConnectPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const pair = useServerFn(requestPairing);
  const refresh = useServerFn(refreshSessionStatus);
  const cancel = useServerFn(cancelPairing);
  const disconnect = useServerFn(disconnectSession);
  const reconnect = useServerFn(reconnectSession);

  const active = data.sessions?.[0] ?? null;
  const [country, setCountry] = useState("HT");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const selected = useMemo(() => COUNTRIES.find((row) => row.iso === country) ?? COUNTRIES[0], [country]);
  const remaining = useCountdown(active?.pairing_code_expires_at);

  const awaiting = active && ["pending", "connecting"].includes(active.status);
  const connected = active?.status === "connected";

  // Poll the live socket state while a pairing is in flight, so the page flips
  // to Connected on its own as soon as WhatsApp confirms the link.
  useEffect(() => {
    if (!awaiting) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const result = await refresh({ data: { session_id: active.id } });
        if (cancelled) return;
        if (result?.status && result.status !== active.status) await router.invalidate();
        if (result?.status === "connected") await router.invalidate();
      } catch {
        /* keep polling quietly */
      }
    }, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [awaiting, active?.id, active?.status, refresh, router]);

  async function handleGenerate() {
    setError("");
    setBusy("generate");
    try {
      const result = await pair({
        data: { phone_number: `${selected.dial}${phone.replace(/\D/g, "")}`, country: selected.name, country_code: `+${selected.dial}` },
      });
      if (result?.ok === false) {
        setError(result.message || "Could not generate a pairing code.");
      } else {
        toast.success("Pairing code generated");
        await router.invalidate();
      }
    } catch (err) {
      setError(err?.message || "Could not reach the WhatsApp service.");
    } finally {
      setBusy("");
    }
  }

  async function runAction(key, fn) {
    setBusy(key);
    setError("");
    try {
      const result = await fn({ data: { session_id: active.id } });
      if (result?.ok === false) setError(result.message || "That action failed.");
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "That action failed.");
    } finally {
      setBusy("");
    }
  }

  async function copyCode() {
    if (!active?.pairing_code) return;
    try {
      await navigator.clipboard.writeText(active.pairing_code);
      setCopied(true);
      toast.success("Code copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Copy failed — select the code manually.");
    }
  }

  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Connect WhatsApp"
        description="Link your number with a real WhatsApp pairing code. Your session stays private to you."
        eyebrow="Workspace"
      />

      {!data.backendConfigured && (
        <Alert className="border-warning/40 bg-warning/10 text-warning">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>The WhatsApp service is not connected yet</AlertTitle>
          <AlertDescription className="text-warning/80">
            Add WHATSAPP_BACKEND_URL and WHATSAPP_BACKEND_KEY in Secrets, then point them at your deployed
            Node.js Baileys service. Pairing stays disabled until then.
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Something went wrong</AlertTitle>
          <AlertDescription className="text-destructive/80">{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="surface overflow-hidden">
          <CardContent className="space-y-6 p-6">
            {connected ? (
              <div className="space-y-5 text-center">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-success/15 text-success">
                  <ShieldCheck className="h-7 w-7" />
                </div>
                <div>
                  <h2 className="font-heading text-xl font-semibold">WhatsApp is connected</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {active.phone_number} · {active.device_name || "Linked device"}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-3">
                  <Button variant="outline" onClick={() => runAction("reconnect", reconnect)} disabled={busy !== ""}>
                    {busy === "reconnect" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                    Reconnect
                  </Button>
                  <Button variant="destructive" onClick={() => runAction("disconnect", disconnect)} disabled={busy !== ""}>
                    {busy === "disconnect" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />}
                    Disconnect
                  </Button>
                </div>
              </div>
            ) : awaiting ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-muted-foreground">Enter this code in WhatsApp</p>
                  <StatusPill status={active.status} />
                </div>

                <div className="glow-ring rounded-2xl border border-grape/30 bg-gradient-to-br from-grape/15 via-magenta/10 to-aqua/10 px-4 py-8 text-center">
                  <p className="font-mono text-3xl font-bold tracking-[0.35em] text-foreground sm:text-4xl">
                    {active.pairing_code || "········"}
                  </p>
                  <p className="mt-3 text-xs uppercase tracking-[0.2em] text-muted-foreground">
                    {remaining > 0 ? `Expires in ${minutes}:${String(seconds).padStart(2, "0")}` : "Code expired — generate a new one"}
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button className="btn-gradient" onClick={copyCode} disabled={!active.pairing_code}>
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    Copy code
                  </Button>
                  <Button variant="outline" onClick={handleGenerate} disabled={busy !== ""}>
                    {busy === "generate" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                    Regenerate
                  </Button>
                  <Button variant="ghost" onClick={() => runAction("cancel", cancel)} disabled={busy !== ""}>
                    {busy === "cancel" ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
                    Cancel pairing
                  </Button>
                </div>

                <ol className="space-y-2 rounded-xl border border-border/70 bg-background/40 p-4 text-sm text-muted-foreground">
                  <li>1. Open WhatsApp on your phone.</li>
                  <li>2. Go to Settings → Linked Devices.</li>
                  <li>3. Tap Link a Device → Link with Phone Number.</li>
                  <li>4. Type the code shown above.</li>
                </ol>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="space-y-2">
                  <Label>Country</Label>
                  <CountrySelect value={country} onChange={setCountry} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">WhatsApp number</Label>
                  <div className="flex items-center gap-2">
                    <span className="grid h-11 shrink-0 place-items-center rounded-lg border border-input bg-secondary/60 px-3 text-sm font-medium">
                      {selected.flag} +{selected.dial}
                    </span>
                    <Input
                      id="phone"
                      inputMode="numeric"
                      autoComplete="tel"
                      placeholder="Your number without the country code"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value.replace(/[^\d\s]/g, ""))}
                      className="h-11"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Use the number that is active on WhatsApp. A code will appear here after you generate it.
                  </p>
                </div>
                <Button
                  className="btn-gradient h-11 w-full"
                  onClick={handleGenerate}
                  disabled={busy !== "" || !data.backendConfigured || phone.replace(/\D/g, "").length < 6}
                >
                  {busy === "generate" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plug className="h-4 w-4" />}
                  Generate pairing code
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card className="surface">
            <CardContent className="space-y-3 p-6">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Smartphone className="h-4 w-4 text-aqua" />
                Session reward
              </div>
              <p className="text-3xl font-heading font-bold gradient-text">+{data.sessionReward ?? 50} coins</p>
              <p className="text-sm text-muted-foreground">
                Awarded once, the first time this account links a verified WhatsApp session.
              </p>
            </CardContent>
          </Card>

          <Card className="surface">
            <CardContent className="space-y-3 p-6">
              <p className="text-sm font-semibold">Recent session events</p>
              {data.events?.length ? (
                <ul className="space-y-2">
                  {data.events.slice(0, 6).map((event) => (
                    <li key={event.id} className="flex items-start justify-between gap-3 text-sm">
                      <span className="text-muted-foreground">{event.message || event.event_type}</span>
                      <StatusPill status={event.event_type === "connected" ? "connected" : event.event_type} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No session activity yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}