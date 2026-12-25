import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, ArrowLeft, Check, Loader2, QrCode, Smartphone } from "lucide-react";
import { getSessionStatus, refreshSessionCode, startPairing, startQr } from "@/lib/fns/whatsapp";
import { PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import QrPanel from "@/components/app/connect/QrPanel";
import PairingPanel from "@/components/app/connect/PairingPanel";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/_app/connect")({
  component: ConnectPage,
});

const STEPS = [
  { key: "initializing", label: "Initializing" },
  { key: "waiting", label: "Waiting for scan" },
  { key: "connecting", label: "Connecting" },
  { key: "connected", label: "Connected" },
];

function ConnectPage() {
  const router = useRouter();
  const [method, setMethod] = useState(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [qr, setQr] = useState(null);
  const [code, setCode] = useState(null);
  const [expiresAt, setExpiresAt] = useState(null);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [configured, setConfigured] = useState(true);
  const [pairPhone, setPairPhone] = useState(null);
  const [phoneMasked, setPhoneMasked] = useState("");
  const pollRef = useRef(null);

  const doStartQr = useServerFn(startQr);
  const doStartPairing = useServerFn(startPairing);
  const doRefresh = useServerFn(refreshSessionCode);
  const doStatus = useServerFn(getSessionStatus);

  const sessionName = name.trim() || "My WhatsApp";

  const connectQr = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await doStartQr({ data: { name: sessionName } });
      setSessionId(res.sessionId);
      setConfigured(res.configured !== false);
      if (!res.ok) {
        setError(res.error || "Could not start a QR session.");
        setStatus("failed");
      } else {
        setQr(res.qr);
        setExpiresAt(res.expiresAt);
        setStatus("waiting_qr");
      }
    } catch (e) {
      setError(e?.message || "Could not start a QR session.");
    } finally {
      setBusy(false);
    }
  };

  const requestPairing = async (phone) => {
    setBusy(true);
    setError("");
    try {
      // Re-request on the session the dashboard is already watching: a second
      // session would link the phone to a record this page never polls.
      if (sessionId && pairPhone === phone) {
        const res = await doRefresh({ data: { sessionId } });
        if (!res.ok) {
          setError(res.error || "Could not refresh the pairing code.");
        } else {
          if (res.code) setCode(res.code);
          if (res.expiresAt) setExpiresAt(res.expiresAt);
        }
        return;
      }
      setPairPhone(phone);
      const res = await doStartPairing({ data: { name: sessionName, phone } });
      setSessionId(res.sessionId);
      setConfigured(res.configured !== false);
      if (!res.ok) {
        setError(res.error || "Could not request a pairing code.");
        setStatus("failed");
      } else {
        setCode(res.code);
        setExpiresAt(res.expiresAt);
        setStatus("waiting_pairing");
      }
    } catch (e) {
      setError(e?.message || "Could not request a pairing code.");
    } finally {
      setBusy(false);
    }
  };

  const refresh = async () => {
    if (!sessionId) return;
    setBusy(true);
    try {
      const res = await doRefresh({ data: { sessionId } });
      if (res.ok) {
        if (res.qr) setQr(res.qr);
        if (res.code) setCode(res.code);
        setExpiresAt(res.expiresAt);
      } else {
        setError(res.error || "Could not refresh the code.");
      }
    } finally {
      setBusy(false);
    }
  };

  const poll = useCallback(async () => {
    if (!sessionId) return;
    try {
      const res = await doStatus({ data: { sessionId } });
      // Always trust the stored session: the backend mirrors every transition
      // into it, so one failed status call must not freeze the stepper.
      if (res.session) {
        setStatus(res.session.status);
        setConfigured(res.configured !== false);
        if (res.session.phone_masked) setPhoneMasked(res.session.phone_masked);
        if (res.session.status === "failed" && res.session.last_error) setError(res.session.last_error);
        if (res.qr) setQr(res.qr);
        if (res.code) setCode(res.code);
        if (res.expiresAt) setExpiresAt(res.expiresAt);
        if (res.session.status === "connected") {
          clearInterval(pollRef.current);
          router.invalidate();
        }
      }
    } catch {
      /* keep the last known state; the next tick retries */
    }
  }, [sessionId, doStatus, router]);

  useEffect(() => {
    if (!sessionId || status === "connected") return;
    pollRef.current = setInterval(poll, 3000);
    return () => clearInterval(pollRef.current);
  }, [sessionId, status, poll]);

  const activeStep =
    status === "connected" ? 3 : status === "connecting" || status === "reconnecting" ? 2 : sessionId ? 1 : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Connection center"
        title="Connect WhatsApp"
        description="Link a number with a live QR code or a phone pairing code. Credentials are stored on the persistent backend — never in your browser."
        actions={
          sessionId ? (
            <Button
              variant="outline"
              size="sm"
              className="border-white/12 bg-white/[0.03] text-white/70"
              onClick={() => {
                clearInterval(pollRef.current);
                setSessionId(null);
                setPairPhone(null);
                setPhoneMasked("");
                setQr(null);
                setCode(null);
                setExpiresAt(null);
                setStatus(null);
                setError("");
                setMethod(null);
              }}
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Start over
            </Button>
          ) : null
        }
      />

      {!configured && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/25 bg-amber-500/[0.07] p-4 text-[12.5px] text-amber-100/70">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <p>
            The WhatsApp backend is not connected yet. Add <span className="font-mono">WHATSAPP_BACKEND_URL</span> and{" "}
            <span className="font-mono">WHATSAPP_BACKEND_SECRET</span> in the app secrets, deploy the backend folder to
            Render, then reload this page.
          </p>
        </div>
      )}

      <div className="surface rounded-2xl p-5">
        <Label className="text-[11px] uppercase tracking-wider text-white/40">Session name</Label>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Main store, Support desk…"
          className="mt-1.5 max-w-sm border-white/12 bg-white/[0.03] text-white placeholder:text-white/25"
        />
      </div>

      {!method && !sessionId && (
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            {
              key: "qr",
              icon: QrCode,
              title: "QR code",
              body: "Scan a live code from WhatsApp → Linked devices. Fastest when your phone is in your hand.",
            },
            {
              key: "pairing",
              icon: Smartphone,
              title: "Pairing code",
              body: "Get an 8-character code and type it on your phone. Best on desktop or without a camera.",
            },
          ].map(({ key, icon: Icon, title, body }) => (
            <button
              key={key}
              type="button"
              onClick={() => setMethod(key)}
              className={cn(
                "surface surface-hover rounded-2xl p-5 text-left",
                method === key && "border-violet-400/50",
              )}
            >
              <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-gradient-to-br from-violet-500/25 to-cyan-400/10 text-violet-200">
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <p className="mt-3.5 font-display text-[14px] font-semibold text-white">{title}</p>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/45">{body}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-[11.5px] text-violet-300">
                Choose method <ArrowLeft className="h-3 w-3 rotate-180" />
              </span>
            </button>
          ))}
        </div>
      )}

      {(method || sessionId) && (
        <div className="surface rounded-2xl p-5">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-white/60">
                {method === "pairing" ? "Pairing code" : "QR code"}
              </span>
              <StatusPill status={status || (sessionId ? "initializing" : "idle")} />
            </div>
            <div className="flex items-center gap-1.5">
              {STEPS.map((s, i) => (
                <div key={s.key} className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "grid h-5 w-5 place-items-center rounded-full text-[9px] font-semibold",
                      i < activeStep
                        ? "bg-emerald-500/20 text-emerald-300"
                        : i === activeStep
                          ? "bg-violet-500/25 text-violet-200 ring-1 ring-violet-400/40"
                          : "bg-white/5 text-white/25",
                    )}
                  >
                    {i < activeStep ? <Check className="h-3 w-3" /> : i + 1}
                  </span>
                  {i < STEPS.length - 1 && <span className="h-px w-4 bg-white/10" />}
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
            </div>
          )}

          {method === "qr" ? (
            <QrPanel
              qr={qr}
              expiresAt={expiresAt}
              status={status}
              busy={busy}
              configured={configured}
              onConnect={connectQr}
              onRefresh={refresh}
            />
          ) : (
            <PairingPanel
              code={code}
              phone={phoneMasked}
              expiresAt={expiresAt}
              status={status}
              busy={busy}
              configured={configured}
              onRequest={requestPairing}
              onRetry={refresh}
            />
          )}

          {busy && !qr && !code && (
            <p className="mt-4 flex items-center gap-2 text-[12px] text-white/40">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Talking to the WhatsApp backend…
            </p>
          )}
        </div>
      )}
    </div>
  );
}