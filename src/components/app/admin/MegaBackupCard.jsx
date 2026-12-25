import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, CloudUpload, Loader2, Save } from "lucide-react";
import { adminMegaStatus, adminSaveMega } from "@/lib/fns/admin-mega";
import { StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function MegaBackupCard() {
  const doStatus = useServerFn(adminMegaStatus);
  const doSave = useServerFn(adminSaveMega);
  const [status, setStatus] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [folder, setFolder] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    doStatus()
      .then((res) => {
        if (!alive) return;
        setStatus(res);
        setFolder(res.folder || "");
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [doStatus]);

  const save = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await doSave({
        data: { email: email.trim(), password: password || undefined, folder: folder.trim() || undefined },
      });
      if (!res.ok) {
        setError(res.error || "Could not save the Mega account.");
        return;
      }
      setStatus({ ok: true, ...res.mega });
      setPassword("");
      setMessage("Mega backup account saved.");
    } catch (e) {
      setError(e?.message || "Could not save the Mega account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="surface rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CloudUpload className="h-4 w-4 text-fuchsia-300" />
          <h2 className="font-display text-[14px] font-semibold text-white">Mega backup account</h2>
        </div>
        {status && (
          <StatusPill
            status={status.configured ? "success" : "warning"}
            label={status.configured ? "configured" : "not configured"}
          />
        )}
      </div>
      <p className="mt-2 text-[12px] leading-relaxed text-white/45">
        Used to store encrypted session backups off the server. The password is written to the backend's private disk and
        is never shown again — leave it blank to keep the current one.
      </p>

      {status?.email && (
        <p className="mt-2 font-mono text-[11.5px] text-white/40">Signed in as {status.email}</p>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <Label className="text-[11px] uppercase tracking-wider text-white/40">Mega email</Label>
          <Input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            inputMode="email"
            autoComplete="off"
            className="mt-1.5 border-white/12 bg-white/[0.03] text-white placeholder:text-white/25"
          />
        </div>
        <div>
          <Label className="text-[11px] uppercase tracking-wider text-white/40">Mega password</Label>
          <Input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            placeholder={status?.configured ? "•••••••• (unchanged)" : "Your Mega password"}
            autoComplete="new-password"
            className="mt-1.5 border-white/12 bg-white/[0.03] text-white placeholder:text-white/25"
          />
        </div>
        <div className="sm:col-span-2">
          <Label className="text-[11px] uppercase tracking-wider text-white/40">Backup folder</Label>
          <Input
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            placeholder="/knightflow-backups"
            className="mt-1.5 border-white/12 bg-white/[0.03] text-white placeholder:text-white/25"
          />
        </div>
      </div>

      {error && <p className="mt-3 text-[12px] text-rose-300">{error}</p>}
      {message && (
        <p className="mt-3 flex items-center gap-2 text-[12px] text-emerald-300">
          <Check className="h-3.5 w-3.5" /> {message}
        </p>
      )}

      <Button
        onClick={save}
        disabled={busy || !email.trim()}
        className="mt-4 bg-gradient-to-r from-violet-600 to-cyan-500 text-white"
      >
        {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
        Save Mega account
      </Button>
    </div>
  );
}