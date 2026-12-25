import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, GitBranch, Github, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { githubCommitFiles, githubStatus } from "@/lib/fns/github";

const emptyFile = () => ({ path: "", content: "" });

export default function GithubPublishPanel() {
  const loadStatus = useServerFn(githubStatus);
  const commitFiles = useServerFn(githubCommitFiles);
  const uploadRef = useRef(null);

  const [status, setStatus] = useState(null);
  const [message, setMessage] = useState("");
  const [branch, setBranch] = useState("");
  const [files, setFiles] = useState([emptyFile()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadStatus()
      .then((result) => {
        setStatus(result);
        if (result?.repo?.default_branch) setBranch(result.repo.default_branch);
      })
      .catch((err) => setError(err?.message || "Could not reach GitHub."));
  }, []);

  const patchFile = (index, patch) =>
    setFiles((current) => current.map((file, position) => (position === index ? { ...file, ...patch } : file)));

  async function handleUpload(event) {
    const picked = Array.from(event.target.files || []);
    if (!picked.length) return;
    const loaded = await Promise.all(
      picked.map(async (file) => ({ path: file.name, content: await file.text() }))
    );
    setFiles((current) => [...current.filter((file) => file.path || file.content), ...loaded]);
    event.target.value = "";
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const prepared = files
      .map((file) => ({ path: file.path.trim(), content: file.content }))
      .filter((file) => file.path);
    if (!prepared.length) {
      setError("Add at least one file with a path.");
      return;
    }
    if (message.trim().length < 3) {
      setError("Write a commit message.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const result = await commitFiles({ data: { message: message.trim(), branch: branch.trim() || undefined, files: prepared } });
      toast.success(`Pushed ${result.files} file(s) to ${result.branch} · ${result.short}`);
      setFiles([emptyFile()]);
      setMessage("");
      setStatus(await loadStatus());
    } catch (err) {
      setError(err?.message || "The push failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="surface">
        <CardContent className="space-y-4 p-6">
          <div className="flex flex-wrap items-center gap-3">
            <Github className="h-5 w-5 text-grape" />
            <p className="font-heading text-sm font-semibold">
              {status?.repo?.full_name || (status?.connected === false ? "GitHub not connected" : "Connecting…")}
            </p>
            {status?.repo?.default_branch && (
              <Badge variant="secondary" className="gap-1">
                <GitBranch className="h-3 w-3" />
                {status.repo.default_branch}
              </Badge>
            )}
            {status?.repo?.private && <Badge variant="outline">Private</Badge>}
            {status?.repo?.html_url && (
              <a
                href={status.repo.html_url}
                target="_blank"
                rel="noreferrer"
                className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                Open repository <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
              <div className="space-y-2">
                <Label htmlFor="gh-message">Commit message</Label>
                <Input
                  id="gh-message"
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Add WhatsApp backend deployment docs"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="gh-branch">Branch</Label>
                <Input id="gh-branch" value={branch} onChange={(event) => setBranch(event.target.value)} placeholder="main" />
              </div>
            </div>

            <div className="space-y-3">
              {files.map((file, index) => (
                <div key={index} className="space-y-2 rounded-lg border border-border/70 p-3">
                  <div className="flex items-center gap-2">
                    <Input
                      value={file.path}
                      onChange={(event) => patchFile(index, { path: event.target.value })}
                      placeholder="path/to/file.js"
                      className="font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setFiles((current) => current.filter((_, position) => position !== index))}
                      disabled={files.length === 1}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <Textarea
                    value={file.content}
                    onChange={(event) => patchFile(index, { content: event.target.value })}
                    placeholder="Paste the file contents here"
                    className="min-h-[140px] font-mono text-xs"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setFiles((current) => [...current, emptyFile()])}>
                <Plus className="h-4 w-4" />
                Add file
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => uploadRef.current?.click()}>
                <Upload className="h-4 w-4" />
                Upload from device
              </Button>
              <input ref={uploadRef} type="file" multiple hidden onChange={handleUpload} />
              <Button type="submit" className="btn-gradient ml-auto" disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Github className="h-4 w-4" />}
                Commit &amp; push
              </Button>
            </div>
          </form>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>

      <Card className="surface">
        <CardContent className="p-0">
          <p className="border-b border-border/60 p-4 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Recent commits
          </p>
          <div className="divide-y divide-border/60">
            {(status?.commits || []).map((commit) => (
              <div key={commit.sha} className="flex flex-wrap items-center justify-between gap-2 p-4">
                <div className="min-w-0">
                  <p className="truncate text-sm">{commit.message || "(no message)"}</p>
                  <p className="text-xs text-muted-foreground">
                    {commit.author || "unknown"} · {commit.sha}
                  </p>
                </div>
                {commit.date && (
                  <p className="text-xs text-muted-foreground">
                    {new Date(commit.date).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                )}
              </div>
            ))}
            {status?.commits?.length === 0 && (
              <p className="p-6 text-sm text-muted-foreground">No commits in this repository yet.</p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}