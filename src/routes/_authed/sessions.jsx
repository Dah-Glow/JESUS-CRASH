import { useState } from "react";
import { createFileRoute, useRouter, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Loader2, Power, RefreshCw, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusPill } from "@/components/common/StatusPill";
import { EmptyState } from "@/components/common/EmptyState";
import {
  disconnectSession,
  getSessionOverview,
  reconnectSession,
  refreshSessionStatus,
} from "@/lib/fns/sessions";

export const Route = createFileRoute("/_authed/sessions")({
  ssr: false,
  loader: () => getSessionOverview(),
  head: () => ({ meta: [{ title: "My Sessions" }] }),
  component: SessionsPage,
});

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

function SessionsPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const refresh = useServerFn(refreshSessionStatus);
  const reconnect = useServerFn(reconnectSession);
  const disconnect = useServerFn(disconnectSession);

  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function act(key, fn, sessionId) {
    setBusy(`${key}:${sessionId}`);
    setError("");
    try {
      const result = await fn({ data: { session_id: sessionId } });
      if (result?.ok === false) setError(result.message || "That action failed.");
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "That action failed.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Sessions"
        description="Every WhatsApp session on your account, with its live state and history."
        eyebrow="Workspace"
        actions={
          <Button asChild className="btn-gradient">
            <Link to="/connect">Connect a number</Link>
          </Button>
        }
      />

      {error && (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {data.sessions?.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {data.sessions.map((session) => (
            <Card key={session.id} className="surface surface-hover">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-grape/15 text-grape">
                      <Smartphone className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="font-heading text-sm font-semibold">
                        {session.phone_number ? `+${session.phone_number}` : "Pending link"}
                      </p>
                      <p className="text-xs text-muted-foreground">{session.device_name || "WhatsApp device"}</p>
                    </div>
                  </div>
                  <StatusPill status={session.status} />
                </div>

                <dl className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Last connected</dt>
                    <dd className="mt-0.5 font-medium">{formatDate(session.last_connected_at)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Created</dt>
                    <dd className="mt-0.5 font-medium">{formatDate(session.created_date)}</dd>
                  </div>
                </dl>

                {session.error_message && (
                  <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {session.error_message}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => act("refresh", refresh, session.id)}
                    disabled={busy !== ""}
                  >
                    {busy === `refresh:${session.id}` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Refresh
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => act("reconnect", reconnect, session.id)}
                    disabled={busy !== ""}
                  >
                    {busy === `reconnect:${session.id}` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Reconnect
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => act("disconnect", disconnect, session.id)}
                    disabled={busy !== ""}
                  >
                    {busy === `disconnect:${session.id}` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Power className="h-3.5 w-3.5" />
                    )}
                    Disconnect
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Smartphone}
          title="No WhatsApp sessions yet"
          description="Link your number with a pairing code to start running your bot."
          action={
            <Button asChild className="btn-gradient">
              <Link to="/connect">Connect WhatsApp</Link>
            </Button>
          }
        />
      )}

      <Card className="surface">
        <CardContent className="p-5">
          <p className="mb-4 font-heading text-sm font-semibold">Session history</p>
          {data.events?.length ? (
            <ul className="space-y-3">
              {data.events.map((event) => (
                <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-3 last:border-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm">{event.message || event.event_type}</p>
                    <p className="text-xs text-muted-foreground">
                      {event.phone_number || "—"} · {formatDate(event.created_date)}
                    </p>
                  </div>
                  <StatusPill status={event.event_type === "connected" ? "connected" : event.event_type} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No session events recorded yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}