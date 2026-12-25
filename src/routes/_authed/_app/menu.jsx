import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Check, Eye, History, Loader2, Lock, Save, Send } from "lucide-react";
import { getMenuWorkspace } from "@/lib/fns/user";
import { adminPublishMenu, adminRestoreMenu, adminSaveMenu } from "@/lib/fns/admin";
import { PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import MenuForm from "@/components/app/menu/MenuForm";
import MenuPreview from "@/components/app/menu/MenuPreview";
import { useAuth } from "@/lib/AuthContext";
import { fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authed/_app/menu")({
  loader: () => getMenuWorkspace(),
  component: MenuEditorPage,
});

const DEFAULTS = {
  botName: "JESUS-CRASH-V2 Bot",
  ownerName: "Owner",
  prefix: ".",
  title: "Menu",
  imageUrl: "",
  footer: "🔋 Powered by JESUS-CRASH-V2",
  description: "A WhatsApp assistant managed from JESUS-CRASH-V2.",
  welcomeMessage: "Welcome! Type .menu to see what I can do.",
  groupRules: "1. Be respectful.\n2. No spam.\n3. Stay on topic.",
  hiddenCommands: [],
  descriptions: {},
};

function MenuEditorPage() {
  const { versions, published, draft, commands } = Route.useLoaderData();
  const { user } = useAuth();
  const router = useRouter();
  const isAdmin = user?.role === "admin";

  const [config, setConfig] = useState(() => ({ ...DEFAULTS, ...(draft?.config || published?.config || {}) }));
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [draftId, setDraftId] = useState(draft?.id || null);

  const doSave = useServerFn(adminSaveMenu);
  const doPublish = useServerFn(adminPublishMenu);
  const doRestore = useServerFn(adminRestoreMenu);

  const save = async () => {
    setBusy("save");
    setError("");
    setMessage("");
    try {
      const res = await doSave({ data: { config } });
      setDraftId(res.draft.id);
      setMessage("Draft saved.");
      await router.invalidate();
    } catch (e) {
      setError(e?.message || "Could not save the draft.");
    } finally {
      setBusy("");
    }
  };

  const publish = async () => {
    if (!draftId) {
      setError("Save the draft before publishing.");
      return;
    }
    setBusy("publish");
    setError("");
    setMessage("");
    try {
      const res = await doPublish({ data: { id: draftId } });
      setMessage(res.synced ? "Published and pushed to the WhatsApp backend." : `Published. ${res.syncError || ""}`);
      setDraftId(null);
      await router.invalidate();
    } catch (e) {
      setError(e?.message || "Could not publish the menu.");
    } finally {
      setBusy("");
    }
  };

  const restore = async (id) => {
    setBusy("restore");
    setError("");
    try {
      const res = await doRestore({ data: { id } });
      setConfig({ ...DEFAULTS, ...res.draft.config });
      setDraftId(res.draft.id);
      setMessage("Previous version restored into the draft.");
      await router.invalidate();
    } catch (e) {
      setError(e?.message || "Could not restore that version.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Menu editor"
        title="Bot menu"
        description="Design the .menu your members receive, then publish it. Connected sessions pick up the published version immediately."
        actions={
          isAdmin ? (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={save}
                disabled={busy === "save"}
                className="border-white/12 bg-white/[0.03] text-white/75 hover:text-white"
              >
                {busy === "save" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                Save draft
              </Button>
              <Button
                size="sm"
                onClick={publish}
                disabled={busy === "publish"}
                className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white"
              >
                {busy === "publish" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                Publish menu
              </Button>
            </>
          ) : null
        }
      />

      {!isAdmin && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-white/12 bg-white/[0.03] p-4 text-[12.5px] text-white/50">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-white/35" />
          The published menu is controlled by the platform owner. You can preview exactly what members receive.
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
        </div>
      )}
      {message && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200">
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {message}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={published ? "published" : "draft"} label={published ? `published v${published.version}` : "nothing published"} />
        {draft && <StatusPill status="draft" label={`draft v${draft.version}`} />}
        {published?.published_at && (
          <span className="text-[11px] text-white/30">live since {fmtDateTime(published.published_at)}</span>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="surface rounded-2xl p-5">
          {isAdmin ? (
            <MenuForm config={config} onChange={setConfig} commands={commands} />
          ) : (
            <div className="space-y-3 text-[12.5px] text-white/55">
              <p className="font-display text-[13px] font-semibold text-white">Published configuration</p>
              <dl className="grid gap-2 sm:grid-cols-2">
                {[
                  ["Bot name", published?.config?.botName],
                  ["Owner", published?.config?.ownerName],
                  ["Prefix", published?.config?.prefix],
                  ["Footer", published?.config?.footer],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-[10.5px] uppercase tracking-wider text-white/30">{k}</dt>
                    <dd className="text-white/70">{v || "—"}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-white/35">
            <Eye className="h-3.5 w-3.5" /> Preview
          </div>
          <MenuPreview config={config} commands={commands} />
        </div>
      </div>

      {versions.length > 0 && (
        <div className="surface rounded-2xl p-5">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-white/40" />
            <h2 className="font-display text-[14px] font-semibold text-white">Version history</h2>
          </div>
          <div className="mt-3 divide-y divide-white/6">
            {versions.map((v) => (
              <div key={v.id} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="text-[12.5px] text-white/80">
                    v{v.version} <StatusPill status={v.status} />
                  </p>
                  <p className="text-[10.5px] text-white/30">
                    {v.status === "published" ? `published ${fmtDateTime(v.published_at)}` : `saved ${fmtDateTime(v.created_date)}`}
                  </p>
                </div>
                {isAdmin && v.status !== "draft" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => restore(v.id)}
                    disabled={busy === "restore"}
                    className="border-white/12 bg-white/[0.03] text-white/70 hover:text-white"
                  >
                    Restore
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}