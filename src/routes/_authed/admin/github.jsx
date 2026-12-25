import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Github, Save } from "lucide-react";
import { adminSaveSetting, adminSystem } from "@/lib/fns/admin";
import { PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/github")({
  loader: () => adminSystem(),
  component: AdminGithub,
});

function AdminGithub() {
  const { settings } = Route.useLoaderData();
  const router = useRouter();
  const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  const [repo, setRepo] = useState(map.github_repo_url || "");
  const [branch, setBranch] = useState(map.github_branch || "main");
  const [note, setNote] = useState(map.github_last_sync_note || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const doSave = useServerFn(adminSaveSetting);

  const save = async () => {
    setBusy(true);
    setMessage("");
    try {
      await doSave({ data: { key: "github_repo_url", value: repo, description: "Connected repository" } });
      await doSave({ data: { key: "github_branch", value: branch, description: "Tracked branch" } });
      await doSave({ data: { key: "github_last_sync_note", value: note, description: "Last sync note" } });
      setMessage("Repository details saved.");
      await router.invalidate();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Source"
        title="GitHub integration"
        description="Record which repository this deployment tracks. Two-way sync and pull requests are connected from the platform dashboard, not from app code."
        actions={
          <Button onClick={save} disabled={busy} className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
            <Save className="mr-1.5 h-3.5 w-3.5" /> Save
          </Button>
        }
      />

      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200">
          <Check className="h-3.5 w-3.5" /> {message}
        </div>
      )}

      <div className="surface rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <Github className="h-4 w-4 text-white/60" />
          <h2 className="font-display text-[14px] font-semibold text-white">Tracked repository</h2>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label className="text-[11px] uppercase tracking-wider text-white/40">Repository URL</Label>
            <Input
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
              placeholder="https://github.com/owner/repository"
              className="mt-1.5 border-white/12 bg-white/[0.03] text-white placeholder:text-white/25"
            />
          </div>
          <div>
            <Label className="text-[11px] uppercase tracking-wider text-white/40">Branch</Label>
            <Input
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              className="mt-1.5 border-white/12 bg-white/[0.03] text-white"
            />
          </div>
          <div>
            <Label className="text-[11px] uppercase tracking-wider text-white/40">Last sync note</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional"
              className="mt-1.5 border-white/12 bg-white/[0.03] text-white placeholder:text-white/25"
            />
          </div>
        </div>
        {map.github_repo_url && (
          <p className="mt-3 text-[11px] text-white/30">
            Recorded {fmtDateTime(settings.find((s) => s.key === "github_repo_url")?.updated_date)}
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="surface rounded-2xl p-5">
          <StatusPill status="info" label="two-way sync" />
          <p className="mt-3 text-[12.5px] leading-relaxed text-white/45">
            Repository sync pushes this project's code to GitHub and pulls changes back. It is enabled from the
            platform's repository controls, where the GitHub account is authorized.
          </p>
        </div>
        <div className="surface rounded-2xl p-5">
          <StatusPill status="info" label="data connector" />
          <p className="mt-3 text-[12.5px] leading-relaxed text-white/45">
            A GitHub connector lets the app read issues, pull requests and releases at runtime. Connect it from
            Integrations, then server functions can query it.
          </p>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-white/25">
        Nothing on this page stores a token. GitHub credentials are held by the platform, never by app code.
      </p>
    </div>
  );
}