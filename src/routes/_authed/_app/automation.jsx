import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Zap } from "lucide-react";
import { listSessions } from "@/lib/fns/whatsapp";
import { getBotState, saveBotState } from "@/lib/fns/bot";
import { BackendNotice, EmptyState, PageHeader, StatusPill } from "@/components/app/ui-bits";
import AutomationToggles from "@/components/app/automation/AutomationToggles";
import ListEditor from "@/components/app/automation/ListEditor";
import WarningsPanel from "@/components/app/automation/WarningsPanel";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/_app/automation")({
  ssr: false,
  loader: () => listSessions(),
  head: () => ({ meta: [{ title: "Automation — JESUS-CRASH-V2" }] }),
  component: AutomationPage,
});

function AutomationPage() {
  const { sessions, backend } = Route.useLoaderData();
  const loadState = useServerFn(getBotState);
  const saveState = useServerFn(saveBotState);

  const [sessionId, setSessionId] = useState(sessions[0]?.id || null);
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!sessionId) return;
    setBusy(true);
    try {
      const res = await loadState({ data: { sessionId } });
      setState(res.state);
      setError(res.ok ? "" : res.error || "Could not read the bot settings.");
    } catch (err) {
      setError(err?.message || "Could not read the bot settings.");
    } finally {
      setBusy(false);
    }
  }, [sessionId, loadState]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const persist = async (patch) => {
    if (!sessionId) return;
    setBusy(true);
    try {
      const res = await saveState({ data: { sessionId, ...patch } });
      if (res.state) setState(res.state);
      setError(res.ok ? "" : res.error || "Could not save the change.");
    } catch (err) {
      setError(err?.message || "Could not save the change.");
    } finally {
      setBusy(false);
    }
  };

  if (!sessions.length) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Automation" title="Automation & moderation" />
        <EmptyState
          icon={Zap}
          title="No session yet"
          description="Connect a WhatsApp number first — automations belong to a live session."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Automation"
        title="Automation & moderation"
        description="Every switch below is the real backend state the command engine reads. Changes take effect immediately."
      />

      {sessions.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {sessions.map((session) => (
            <button
              key={session.id}
              type="button"
              onClick={() => setSessionId(session.id)}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-3 py-2 text-[12px] transition-colors",
                session.id === sessionId
                  ? "border-violet-400/40 bg-violet-500/10 text-white"
                  : "border-white/10 bg-white/[0.02] text-white/60 hover:border-white/20",
              )}
            >
              {session.name}
              <StatusPill status={session.status} />
            </button>
          ))}
        </div>
      )}

      {!backend.configured && <BackendNotice configured={backend.configured} />}

      {error && (
        <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">
          {error}
        </div>
      )}

      {!state ? (
        <p className="flex items-center gap-2 text-[12px] text-white/40">
          {busy ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Reading the session…
            </>
          ) : (
            "No automation state yet — connect this session to the backend first."
          )}
        </p>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <AutomationToggles
              automations={state.automations}
              disabled={busy}
              onToggle={(key, value) => persist({ automations: { [key]: value } })}
            />
            <WarningsPanel
              warnings={state.warnings}
              disabled={busy}
              onClear={() => persist({ clearWarnings: true })}
            />
            <ListEditor
              title="Banned words"
              hint="One per line. Matched as whole words, ignoring case, accents and punctuation."
              placeholder={"badword\nanother word"}
              values={state.badwords}
              disabled={busy}
              onSave={(badwords) => persist({ badwords })}
            />
            <ListEditor
              title="Sudo users"
              hint="Numbers with bot-admin access: owner-level automation and moderation commands."
              placeholder="15551234567"
              values={state.sudo}
              disabled={busy}
              onSave={(sudo) => persist({ sudo })}
            />
            <ListEditor
              title="Private-mode access"
              hint="Numbers allowed to use the bot while private mode is on. On WhatsApp the owner sends .pair add <number> and the person replies .pair confirm."
              placeholder="15551234567"
              values={state.allowed}
              disabled={busy}
              onSave={(allowed) => persist({ allowed })}
            />
          </div>

          <p className="text-[11px] text-white/30">
            Tracked bot messages: {state.tracked} ·{" "}
            {state.pending.length
              ? `${state.pending.length} pair request(s) awaiting confirmation`
              : "No pending pair requests"}
          </p>
        </>
      )}
    </div>
  );
}