import { useState } from "react";
import { createFileRoute, useRouter, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Loader2, Save, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader } from "@/components/common/PageHeader";
import { AdminsOnly } from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/AuthContext";
import { listCommands, saveCustomCommand } from "@/lib/fns/commands";

export const Route = createFileRoute("/_authed/command-builder")({
  ssr: false,
  loader: () => listCommands(),
  head: () => ({ meta: [{ title: "Command Builder" }] }),
  component: CommandBuilderGate,
});

// Command creation is an administrator tool: regular users only ever see the
// official catalogue on the Commands page.
function CommandBuilderGate() {
  const { user, isLoadingAuth } = useAuth();
  if (isLoadingAuth) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <p className="text-sm text-muted-foreground">Checking your access…</p>
      </div>
    );
  }
  if (user?.role !== "admin") return <AdminsOnly />;
  return <CommandBuilderPage />;
}

const EMPTY = {
  name: "",
  prefix: ".",
  description: "",
  category: "general",
  trigger_type: "exact",
  response_type: "text",
  response_text: "",
  response_image_url: "",
  reaction_emoji: "",
  visibility: "public",
  enabled: true,
};

function CommandBuilderPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const save = useServerFn(saveCustomCommand);

  const [form, setForm] = useState({ ...EMPTY, prefix: data.prefix || "." });
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function set(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function startNew() {
    setEditingId(null);
    setForm({ ...EMPTY, prefix: data.prefix || "." });
    setError("");
  }

  function startEdit(command) {
    setEditingId(command.id);
    setForm({
      name: command.name || "",
      prefix: command.prefix || data.prefix || ".",
      description: command.description || "",
      category: command.category || "general",
      trigger_type: command.trigger_type || "exact",
      response_type: command.response_type || "text",
      response_text: command.response_text || "",
      response_image_url: command.response_image_url || "",
      reaction_emoji: command.reaction_emoji || "",
      visibility: command.visibility || "public",
      enabled: Boolean(command.enabled),
    });
    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await save({ data: { ...form, ...(editingId ? { id: editingId } : {}) } });
      toast.success(editingId ? "Command updated" : "Command created");
      startNew();
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "Could not save this command.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Command Builder"
        description="Create your own WhatsApp commands that reply with text, an image, or an emoji reaction."
        eyebrow="Automation"
        actions={
          <Button asChild variant="outline">
            <Link to="/commands">Back to commands</Link>
          </Button>
        }
      />

      {error && (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Card className="surface">
          <CardContent className="p-6">
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="name">Command name</Label>
                  <Input
                    id="name"
                    value={form.name}
                    onChange={(event) => set("name", event.target.value)}
                    placeholder="hello"
                    required
                  />
                  <p className="text-xs text-muted-foreground">Letters, numbers, dashes or underscores.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="prefix">Prefix</Label>
                  <Input
                    id="prefix"
                    value={form.prefix}
                    onChange={(event) => set("prefix", event.target.value)}
                    maxLength={3}
                    placeholder="."
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Input
                  id="description"
                  value={form.description}
                  onChange={(event) => set("description", event.target.value)}
                  placeholder="What this command does"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>Category</Label>
                  <Select value={form.category} onValueChange={(value) => set("category", value)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["general", "media", "utility", "fun", "admin"].map((item) => (
                        <SelectItem key={item} value={item} className="capitalize">
                          {item}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Trigger</Label>
                  <Select value={form.trigger_type} onValueChange={(value) => set("trigger_type", value)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="exact">Exact match</SelectItem>
                      <SelectItem value="starts_with">Starts with</SelectItem>
                      <SelectItem value="contains">Contains</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Response</Label>
                  <Select value={form.response_type} onValueChange={(value) => set("response_type", value)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="text">Text</SelectItem>
                      <SelectItem value="image">Image</SelectItem>
                      <SelectItem value="reaction">Reaction</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {form.response_type === "text" && (
                <div className="space-y-2">
                  <Label htmlFor="response_text">Reply text</Label>
                  <Textarea
                    id="response_text"
                    value={form.response_text}
                    onChange={(event) => set("response_text", event.target.value)}
                    rows={4}
                    placeholder="Hello! Welcome to Jesus Crash V2."
                  />
                </div>
              )}

              {form.response_type === "image" && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="response_image_url">Image URL</Label>
                    <Input
                      id="response_image_url"
                      value={form.response_image_url}
                      onChange={(event) => set("response_image_url", event.target.value)}
                      placeholder="https://…"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="caption">Caption</Label>
                    <Input
                      id="caption"
                      value={form.response_text}
                      onChange={(event) => set("response_text", event.target.value)}
                      placeholder="Optional caption"
                    />
                  </div>
                </div>
              )}

              {form.response_type === "reaction" && (
                <div className="space-y-2">
                  <Label htmlFor="reaction_emoji">Reaction emoji</Label>
                  <Input
                    id="reaction_emoji"
                    value={form.reaction_emoji}
                    onChange={(event) => set("reaction_emoji", event.target.value)}
                    maxLength={8}
                    placeholder="⚡"
                    className="w-24 text-center text-xl"
                  />
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Visibility</Label>
                  <Select value={form.visibility} onValueChange={(value) => set("visibility", value)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="public">Public</SelectItem>
                      <SelectItem value="private">Private</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border/70 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium">Enabled</p>
                    <p className="text-xs text-muted-foreground">Answer this command in WhatsApp</p>
                  </div>
                  <Switch checked={form.enabled} onCheckedChange={(value) => set("enabled", value)} />
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button type="submit" className="btn-gradient" disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {editingId ? "Save changes" : "Create command"}
                </Button>
                {editingId && (
                  <Button type="button" variant="ghost" onClick={startNew}>
                    Cancel edit
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="surface">
          <CardContent className="p-0">
            <div className="border-b border-border/60 p-5">
              <p className="font-heading text-sm font-semibold">Your commands</p>
              <p className="text-xs text-muted-foreground">Pick one to edit it</p>
            </div>
            {data.custom?.length ? (
              <div className="divide-y divide-border/60">
                {data.custom.map((command) => (
                  <button
                    key={command.id}
                    type="button"
                    onClick={() => startEdit(command)}
                    className="flex w-full items-center justify-between gap-2 p-4 text-left transition-colors hover:bg-secondary/50"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-semibold">
                        {command.prefix}
                        {command.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {command.response_type === "reaction"
                          ? `Reacts with ${command.reaction_emoji}`
                          : command.response_type === "image"
                            ? command.response_image_url
                            : command.response_text}
                      </p>
                    </div>
                    <Badge variant={command.enabled ? "default" : "outline"}>
                      {command.enabled ? "On" : "Off"}
                    </Badge>
                  </button>
                ))}
              </div>
            ) : (
              <div className="p-6 text-center">
                <Wand2 className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">No commands yet. Create your first one.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}