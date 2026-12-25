import { useEffect, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { GitBranch } from "lucide-react";
import {
  updatesCheck,
  updatesInstall,
  updatesOverview,
  updatesReject,
  updatesRollback,
  updatesSaveSettings,
} from "@/lib/fns/updates";
import { BackendNotice, PageHeader } from "@/components/app/ui-bits";
import UpdatesSettingsCard from "@/components/app/admin/updates/UpdatesSettingsCard";
import UpdateList from "@/components/app/admin/updates/UpdateList";
import UpdateHistory from "@/components/app/admin/updates/UpdateHistory";

export const Route = createFileRoute("/_authed/admin/updates")({
  loader: () => updatesOverview(),
  component: AdminUpdates,
});

function AdminUpdates() {
  const overview = Route.useLoaderData();
  const router = useRouter();
  const check = useServerFn(updatesCheck);
  const install = useServerFn(updatesInstall);
  const reject = useServerFn(updatesReject);
  const rollback = useServerFn(updatesRollback);
  const saveSettings = useServerFn(updatesSaveSettings);

  const [enabled, setEnabled] = useState(Boolean(overview.settings?.enabled));
  const [intervalHours, setIntervalHours] = useState(Number(overview.settings?.intervalHours) || 24);
  const [notify, setNotify] = useState(overview.settings?.notify !== false);
  const [busy, setBusy] = useState(false);
  const [busyFile, setBusyFile] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!overview.settings) return;
    setEnabled(Boolean(overview.settings.enabled));
    setIntervalHours(Number(overview.settings.intervalHours) || 24);
    setNotify(overview.settings.notify !== false);
  }, [overview.settings]);

  const runCheck = async () => {
    setBusy(true);
    setMessage("");
    try {
      const result = await check();
      if (!result.ok) setMessage(result.error || "The check failed.");
      else {
        const counts = result.overview?.counts;
        setMessage(
          counts
            ? `Checked: ${counts.added} new, ${counts.modified} modified, ${counts.removed} removed.`
            : "Check finished.",
        );
      }
      await router.invalidate();
    } finally {
      setBusy(false);
    }
  };

  const runSave = async () => {
    setBusy(true);
    setMessage("");
    try {
      const result = await saveSettings({ data: { enabled, intervalHours, notify } });
      setMessage(result.ok ? "Schedule saved." : result.error);
      await router.invalidate();
    } finally {
      setBusy(false);
    }
  };

  const runInstall = async (file) => {
    setBusyFile(file);
    setMessage("");
    try {
      const result = await install({ data: { file } });
      setMessage(
        result.ok
          ? result.activated
            ? `${file} installed and activated.`
            : `${file} installed. It is stored for reference and not loaded by the engine.`
          : result.error,
      );
      await router.invalidate();
    } finally {
      setBusyFile("");
    }
  };

  const runReject = async (file) => {
    setBusyFile(file);
    setMessage("");
    try {
      const result = await reject({ data: { file } });
      setMessage(result.ok ? `${file} dismissed.` : result.error);
      await router.invalidate();
    } finally {
      setBusyFile("");
    }
  };

  const runRollback = async (file) => {
    setBusyFile(file);
    setMessage("");
    try {
      const result = await rollback({ data: { file } });
      setMessage(result.ok ? `${file} restored from backup. Restart the service to reload it.` : result.error);
      await router.invalidate();
    } finally {
      setBusyFile("");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Source"
        title="GitHub updates"
        description="Review command files from the configured repository. Nothing is downloaded into the running engine without your approval, and every install is backed up and reversible."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-[11px] text-white/50">
            <GitBranch className="h-3.5 w-3.5" /> {overview.repo || "repository not set"}
          </span>
        }
      />

      <BackendNotice configured={overview.configured} error={overview.error} />

      {overview.settings ? (
        <UpdatesSettingsCard
          overview={overview}
          enabled={enabled}
          intervalHours={intervalHours}
          notify={notify}
          onToggle={setEnabled}
          onInterval={setIntervalHours}
          onNotify={setNotify}
          onCheck={runCheck}
          onSave={runSave}
          busy={busy}
        />
      ) : null}

      {message ? (
        <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-white/65">{message}</p>
      ) : null}

      {overview.settings ? (
        <>
          <UpdateList changes={overview.changes || []} busyFile={busyFile} onInstall={runInstall} onReject={runReject} />
          <UpdateHistory
            history={overview.history || []}
            installed={overview.installed || []}
            busyFile={busyFile}
            onRollback={runRollback}
          />
        </>
      ) : null}
    </div>
  );
}