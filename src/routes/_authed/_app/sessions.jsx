import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Plus, PlugZap, RefreshCw, Smartphone, Trash2 } from "lucide-react";
import { deleteSession, disconnectSession, listSessions, reconnectSession } from "@/lib/fns/whatsapp";
import { BackendNotice, EmptyState, PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authed/_app/sessions")({
  loader: () => listSessions(),
  component: SessionsPage,
});

function SessionsPage() {
  const { sessions, backend } = Route.useLoaderData();
  const router = useRouter();
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  const doReconnect = useServerFn(reconnectSession);
  const doDisconnect = useServerFn(disconnectSession);
  const doDelete = useServerFn(deleteSession);

  const run = async (id, fn, label) => {
    setBusyId(id);
    setError("");
    try {
      const res = await fn({ data: { sessionId: id } });
      if (res && res.ok === false) setError(res.error || `${label} failed.`);
      else await router.invalidate();
    } catch (e) {
      setError(e?.message || `${label} failed.`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sessions"
        title="My sessions"
        description="Every linked number, its live status and health. Each session is isolated to your account."
        actions={
          <Button asChild size="sm" className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
            <Link to="/connect"><Plus className="mr-1.5 h-3.5 w-3.5" /> New session</Link>
          </Button>
        }
      />

      <BackendNotice configured={backend.configured} />

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
        </div>
      )}

      {sessions.length === 0 ? (
        <EmptyState
          icon={Smartphone}
          title="No sessions yet"
          description="Link a WhatsApp number with a QR code or pairing code. You can run several numbers side by side."
          action={
            <Button asChild size="sm" className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
              <Link to="/connect">Connect WhatsApp</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3">
          {sessions.map((s) => (
            <div key={s.id} className="surface rounded-2xl p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-[14px] font-semibold text-white">{s.name}</p>
                    <StatusPill status={s.status} />
                    <StatusPill status={s.health} label={`${s.health} health`} />
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-white/40">
                    {s.phone_masked || "number pending"} · via {s.method === "qr" ? "QR code" : "pairing code"} · created{" "}
                    {fmtDateTime(s.created_date)} ·{" "}
                    {s.connected_at ? `connected ${fmtDateTime(s.connected_at)}` : "never connected"} · last seen{" "}
                    {fmtDateTime(s.last_seen_at)}
                  </p>
                  {s.last_error && <p className="mt-1 text-[11px] text-rose-300/80">{s.last_error}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === s.id}
                    onClick={() => run(s.id, doReconnect, "Reconnect")}
                    className="border-white/12 bg-white/[0.03] text-white/75 hover:text-white"
                  >
                    <RefreshCw className={busyId === s.id ? "mr-1.5 h-3.5 w-3.5 animate-spin" : "mr-1.5 h-3.5 w-3.5"} />
                    Reconnect
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === s.id || s.status === "disconnected"}
                    onClick={() => run(s.id, doDisconnect, "Disconnect")}
                    className="border-white/12 bg-white/[0.03] text-white/75 hover:text-white"
                  >
                    <PlugZap className="mr-1.5 h-3.5 w-3.5" /> Disconnect
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-rose-400/25 bg-rose-500/10 text-rose-200 hover:bg-rose-500/15 hover:text-rose-100"
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="border-white/10 bg-[#0b0916]">
                      <AlertDialogHeader>
                        <AlertDialogTitle className="text-white">Delete “{s.name}”?</AlertDialogTitle>
                        <AlertDialogDescription className="text-white/50">
                          The session credentials are removed from the backend and the number is unlinked. This cannot be
                          undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="border-white/12 bg-transparent text-white/70">Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => run(s.id, doDelete, "Delete")}
                          className="bg-rose-500 text-white hover:bg-rose-600"
                        >
                          Delete session
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}