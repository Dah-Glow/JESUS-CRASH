import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Loader2, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusPill } from "@/components/common/StatusPill";
import CountrySelect from "@/components/connect/CountrySelect";
import ConnectionMethodPicker from "@/components/connect/ConnectionMethodPicker";
import QrPanel from "@/components/connect/QrPanel";
import PairingCodePanel from "@/components/connect/PairingCodePanel";
import ConnectedPanel from "@/components/connect/ConnectedPanel";
import { COUNTRIES } from "@/lib/countries";
import {
  cancelPairing,
  disconnectSession,
  getSessionOverview,
  reconnectSession,
  refreshQrCode,
  refreshSessionStatus,
  startConnection,
} from "@/lib/fns/sessions";

export const Route = createFileRoute("/_authed/connect")({
  ssr: false,
  loader: () => getSessionOverview(),
  head: () => ({ meta: [{ title: "Connect WhatsApp" }] }),
  component: ConnectPage,
});

function ConnectPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const start = useServerFn(startConnection);
  const refresh = useServerFn(refreshSessionStatus);
  const refreshQr = useServerFn(refreshQrCode);
  const cancel = useServerFn(cancelPairing);
  const disconnect = useServerFn(disconnectSession);
  const reconnect = useServerFn(reconnectSession);

  const active = data.sessions?.[0] ?? null;
  const [live, setLive] = useState(null);
  const [country, setCountry] = useState("HT");
  const [phone, setPhone] = useState("");
  const [method, setMethod] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const selected = useMemo(() => COUNTRIES.find((row) => row.iso === country) ?? COUNTRIES[0], [country]);

  // A new session row means a new attempt: drop the previous live state.
  useEffect(() => {
    setLive(null);
    setError("");
  }, [active?.id]);

  const session = active ? { ...active, ...(live || {}) } : null;
  const status = session?.status;
  const awaiting = status === "pending" || status === "connecting";
  const connected = status === "connected";

  // Poll the live job while it runs. The backend answers instantly, so this
  // never holds a request open and the page updates on its own.
  useEffect(() => {
    if (!active?.id || !awaiting) return;
    let cancelled = false;
    let failures = 0;

    const tick = async () => {
      try {
        const result = await refresh({ data: { session_id: active.id } });
        if (cancelled) return;
        failures = 0;
        if (result?.ok === false) {
          setError(result.message || "Lost contact with the WhatsApp service.");
          return;
        }
        setLive({
          status: result.status,
          qr_image: result.qr_image || null,
          qr_expires_at: result.qr_expires_at || null,
          pairing_code: result.pairing_code || null,
          pairing_code_expires_at: result.pairing_code_expires_at || null,
          error_message: result.error || null,
          device_name: result.device_name || active.device_name,
          phone_number: result.session?.phone_number || active.phone_number,
        });
        if (result.status === "connected") {
          setError("");
          toast.success("WhatsApp connected");
          await router.invalidate();
        } else if (result.status === "error") {
          setError(result.error || "The WhatsApp connection failed.");
        }
      } catch (err) {
        if (cancelled) return;
        failures += 1;
        if (failures >= 4) setError("Lost contact with the WhatsApp service. Check the backend, then retry.");
      }
    };

    tick();
    const timer = setInterval(tick, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active?.id, awaiting, refresh, router]);

  async function handleStart(choice) {
    setError("");
    setBusy("start");
    try {
      const payload = { method: choice };
      if (choice === "pair") {
        payload.phone_number = phone.replace(/\D/g, "");
        payload.country = selected.name;
        payload.country_code = `+${selected.dial}`;
      }
      const result = await start({ data: payload });
      if (result?.ok === false) {
        setError(result.message || "Could not start the connection.");
        return;
      }
      setLive({ status: result.session?.status || "pending" });
      await router.invalidate();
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
      setLive(null);
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "That action failed.");
    } finally {
      setBusy("");
    }
  }

  async function handleRefreshQr() {
    setBusy("qr");
    setError("");
    try {
      const result = await refreshQr({ data: { session_id: active.id } });
      if (result?.ok === false) {
        setError(result.message || "Could not refresh the QR code.");
        return;
      }
      setLive((prev) => ({ ...(prev || {}), qr_image: null, qr_expires_at: null }));
      toast.success("New QR code requested");
    } catch (err) {
      setError(err?.message || "Could not refresh the QR code.");
    } finally {
      setBusy("");
    }
  }

  function renderPanel() {
    if (connected) {
      return (
        <ConnectedPanel
          session={session}
          busy={busy}
          onReconnect={() => runAction("reconnect", reconnect)}
          onDisconnect={() => runAction("disconnect", disconnect)}
        />
      );
    }

    if (session && awaiting) {
      return session.auth_method === "qr" ? (
        <QrPanel
          qrImage={session.qr_image}
          expiresAt={session.qr_expires_at}
          onRefresh={handleRefreshQr}
          onCancel={() => runAction("cancel", cancel)}
          busy={busy}
        />
      ) : (
        <PairingCodePanel
          code={session.pairing_code}
          expiresAt={session.pairing_code_expires_at}
          phone={session.phone_number}
          onRegenerate={() => handleStart("pair")}
          onCancel={() => runAction("cancel", cancel)}
          busy={busy}
        />
      );
    }

    return (
      <div className="space-y-5">
        {session?.status === "error" && session.error_message && (
          <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4">
            <p className="flex items-center gap-2 text-sm font-medium">
              <AlertTriangle className="h-4 w-4" />
              Last attempt failed
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{session.error_message}</p>
          </div>
        )}

        <ConnectionMethodPicker value={method} onSelect={setMethod} disabled={busy !== "" || !data.backendConfigured} />

        {method === "pair" && (
          <div className="space-y-4">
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
                Use the number that is active on WhatsApp. The code appears here once WhatsApp answers.
              </p>
            </div>
            <Button
              className="btn-gradient h-11 w-full"
              onClick={() => handleStart("pair")}
              disabled={busy !== "" || !data.backendConfigured || phone.replace(/\D/g, "").length < 6}
            >
              {busy === "start" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Generate pairing code
            </Button>
          </div>
        )}

        {method === "qr" && (
          <Button
            className="btn-gradient h-11 w-full"
            onClick={() => handleStart("qr")}
            disabled={busy !== "" || !data.backendConfigured}
          >
            {busy === "start" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Show QR code
          </Button>
        )}

        {!method && (
          <p className="text-sm text-muted-foreground">Choose how you want to link your WhatsApp account.</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Connect WhatsApp"
        description="Link your number by scanning a QR code or with an 8-character pairing code. Your session stays private to you."
        eyebrow="Workspace"
      />

      {!data.backendConfigured && (
        <Alert className="border-warning/40 bg-warning/10 text-warning">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>The WhatsApp service is not connected yet</AlertTitle>
          <AlertDescription className="text-warning/80">
            Add WHATSAPP_BACKEND_URL and WHATSAPP_BACKEND_KEY in Secrets, then point them at your deployed
            Node.js Baileys service. Connecting stays disabled until then.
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
            {session && awaiting && (
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                  {session.auth_method === "qr" ? "QR login" : "Pairing code"}
                </span>
                <StatusPill status={session.status} />
              </div>
            )}
            {renderPanel()}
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