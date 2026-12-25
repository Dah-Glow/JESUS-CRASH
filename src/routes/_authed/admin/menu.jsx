import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, ExternalLink, Send } from "lucide-react";
import { adminMenuWorkspace, adminPublishMenu, adminRestoreMenu } from "@/lib/fns/admin";
import { PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/menu")({
  loader: () => adminMenuWorkspace(),
  component: AdminMenu,
});

function AdminMenu() {
  const { versions, published, draft } = Route.useLoaderData();
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const doPublish = useServerFn(adminPublishMenu);
  const doRestore = useServerFn(adminRestoreMenu);

  const publish = async (id) => {
    setBusy("publish");
    setError("");
    setMessage("");
    try {
      const res = await doPublish({ data: { id } });
      setMessage(res.synced ? "Published and synced to the backend." : `Published. ${res.syncError || "Backend sync unavailable."}`);
      await router.invalidate();
    } catch (e) {
      setError(e?.message || "Publish failed.");
    } finally {
      setBusy("");
    }
  };

  const restore = async (id) => {
    setBusy("restore");
    setError("");
    try {
      await doRestore({ data: { id } });
      setMessage("Restored into the current draft.");
      await router.invalidate();
    } catch (e) {
      setError(e?.message || "Restore failed.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Content"
        title="Menu management"
        description="Every published and draft version of the bot menu. Publishing pushes the configuration to connected sessions."
        actions={
          <Button asChild size="sm" className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
            <Link to="/menu"><ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open editor</Link>
          </Button>
        }
      />

      {error && <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">{error}</div>}
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200">
          <Check className="h-3.5 w-3.5" /> {message}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={published ? "published" : "draft"} label={published ? `live v${published.version}` : "nothing live"} />
        {draft && <StatusPill status="draft" label={`draft v${draft.version}`} />}
      </div>

      {draft && (
        <div className="surface rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-display text-[14px] font-semibold text-white">Draft v{draft.version} is ready</p>
              <p className="mt-1 text-[12px] text-white/40">
                {draft.config?.botName || "Bot"} · prefix {draft.config?.prefix || "."} · saved {fmtDateTime(draft.created_date)}
              </p>
            </div>
            <Button onClick={() => publish(draft.id)} disabled={busy === "publish"} className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
              <Send className="mr-1.5 h-3.5 w-3.5" /> Publish draft
            </Button>
          </div>
        </div>
      )}

      <div className="surface overflow-hidden rounded-2xl">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-white/8 text-[10.5px] uppercase tracking-wider text-white/35">
              <th className="px-4 py-3 font-medium">Version</th>
              <th className="px-4 py-3 font-medium">State</th>
              <th className="px-4 py-3 font-medium">Bot</th>
              <th className="px-4 py-3 font-medium">Saved</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {versions.map((v) => (
              <tr key={v.id} className="text-[12.5px]">
                <td className="px-4 py-3 font-mono text-white/80">v{v.version}</td>
                <td className="px-4 py-3"><StatusPill status={v.status} /></td>
                <td className="px-4 py-3 text-white/55">{v.config?.botName || "—"}</td>
                <td className="px-4 py-3 text-white/40">{fmtDateTime(v.published_at || v.created_date)}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1.5">
                    {v.status === "draft" && (
                      <Button size="sm" variant="outline" onClick={() => publish(v.id)} disabled={busy === "publish"} className="border-white/12 bg-white/[0.03] text-white/70">
                        Publish
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => restore(v.id)} disabled={busy === "restore"} className="border-white/12 bg-white/[0.03] text-white/70">
                      Restore
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {versions.length === 0 && <p className="px-4 py-6 text-center text-[12.5px] text-white/35">No menu versions yet.</p>}
      </div>
    </div>
  );
}