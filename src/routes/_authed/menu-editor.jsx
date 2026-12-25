import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Loader2, Plus, RotateCcw, Save, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusPill } from "@/components/common/StatusPill";
import { getMenuConfig, publishMenu, resetMenu, saveMenuConfig } from "@/lib/fns/menu";

export const Route = createFileRoute("/_authed/menu-editor")({
  ssr: false,
  loader: () => getMenuConfig(),
  head: () => ({ meta: [{ title: "Menu Editor" }] }),
  component: MenuEditorPage,
});

function renderPreview(draft, prefix) {
  const divider = draft.layout === "boxed" ? "━━━━━━━━━━" : draft.layout === "compact" ? "─────────" : "";
  const lines = [`*${draft.title || "Menu"}*`];
  if (divider) lines.push(divider);
  if (draft.welcome_message) lines.push("", draft.welcome_message);
  if (draft.description) lines.push(draft.description);
  for (const category of draft.categories || []) {
    lines.push("", `*${category.emoji || "•"} ${category.name}*`);
    for (const command of category.commands || []) {
      lines.push(`${prefix}${command.name}${command.description ? ` — ${command.description}` : ""}`);
    }
  }
  if (draft.footer) lines.push("", `_${draft.footer}_`);
  return lines.join("\n");
}

function MenuEditorPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const save = useServerFn(saveMenuConfig);
  const publish = useServerFn(publishMenu);
  const reset = useServerFn(resetMenu);

  const [draft, setDraft] = useState(() => ({
    title: data.menu?.title || "Jesus Crash V2",
    bot_name: data.menu?.bot_name || "Jesus Crash V2",
    owner_name: data.menu?.owner_name || "",
    welcome_message: data.menu?.welcome_message || "",
    description: data.menu?.description || "",
    image_url: data.menu?.image_url || "",
    footer: data.menu?.footer || "",
    accent_color: data.menu?.accent_color || "#a855f7",
    layout: data.menu?.layout || "list",
    categories: Array.isArray(data.menu?.categories) ? data.menu.categories : [],
  }));
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const prefix = ".";

  function set(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function updateCategory(index, patch) {
    setDraft((current) => ({
      ...current,
      categories: current.categories.map((row, position) => (position === index ? { ...row, ...patch } : row)),
    }));
  }

  function addCategory() {
    setDraft((current) => ({ ...current, categories: [...current.categories, { name: "New category", emoji: "•", commands: [] }] }));
  }

  function removeCategory(index) {
    setDraft((current) => ({ ...current, categories: current.categories.filter((_, position) => position !== index) }));
  }

  function addCommand(index) {
    setDraft((current) => ({
      ...current,
      categories: current.categories.map((row, position) =>
        position === index ? { ...row, commands: [...(row.commands || []), { name: "", description: "" }] } : row
      ),
    }));
  }

  function updateCommand(categoryIndex, commandIndex, patch) {
    setDraft((current) => ({
      ...current,
      categories: current.categories.map((row, position) =>
        position === categoryIndex
          ? {
              ...row,
              commands: row.commands.map((command, commandPosition) =>
                commandPosition === commandIndex ? { ...command, ...patch } : command
              ),
            }
          : row
      ),
    }));
  }

  function removeCommand(categoryIndex, commandIndex) {
    setDraft((current) => ({
      ...current,
      categories: current.categories.map((row, position) =>
        position === categoryIndex
          ? { ...row, commands: row.commands.filter((_, commandPosition) => commandPosition !== commandIndex) }
          : row
      ),
    }));
  }

  async function run(key, fn) {
    setBusy(key);
    setError("");
    try {
      await fn({ data: { ...draft, image_url: draft.image_url || "" } });
      toast.success(key === "publish" ? "Menu published — .menu now sends it" : key === "reset" ? "Menu reset" : "Menu saved");
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "Could not save the menu.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Menu Editor"
        description="Design the menu your bot sends when someone types .menu, then publish it."
        eyebrow="Automation"
        actions={<StatusPill status={data.menu?.status || "draft"} />}
      />

      {error && (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          <Card className="surface">
            <CardContent className="space-y-4 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="title">Menu title</Label>
                  <Input id="title" value={draft.title} onChange={(event) => set("title", event.target.value)} maxLength={60} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bot_name">Bot name</Label>
                  <Input id="bot_name" value={draft.bot_name} onChange={(event) => set("bot_name", event.target.value)} maxLength={40} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="owner_name">Owner name</Label>
                  <Input id="owner_name" value={draft.owner_name} onChange={(event) => set("owner_name", event.target.value)} maxLength={40} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="footer">Footer</Label>
                  <Input id="footer" value={draft.footer} onChange={(event) => set("footer", event.target.value)} maxLength={160} />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="welcome_message">Welcome message</Label>
                <Textarea
                  id="welcome_message"
                  value={draft.welcome_message}
                  onChange={(event) => set("welcome_message", event.target.value)}
                  rows={2}
                  maxLength={400}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={draft.description}
                  onChange={(event) => set("description", event.target.value)}
                  rows={2}
                  maxLength={400}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="image_url">Menu image URL</Label>
                  <Input
                    id="image_url"
                    value={draft.image_url}
                    onChange={(event) => set("image_url", event.target.value)}
                    placeholder="https://…"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="accent_color">Accent colour</Label>
                  <div className="flex items-center gap-2">
                    <input
                      id="accent_color"
                      type="color"
                      value={draft.accent_color}
                      onChange={(event) => set("accent_color", event.target.value)}
                      className="h-10 w-12 cursor-pointer rounded-lg border border-input bg-transparent"
                    />
                    <Input value={draft.accent_color} onChange={(event) => set("accent_color", event.target.value)} className="h-10" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Layout</Label>
                  <Select value={draft.layout} onValueChange={(value) => set("layout", value)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="list">List</SelectItem>
                      <SelectItem value="compact">Compact</SelectItem>
                      <SelectItem value="boxed">Boxed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="surface">
            <CardContent className="space-y-4 p-6">
              <div className="flex items-center justify-between">
                <p className="font-heading text-sm font-semibold">Categories</p>
                <Button size="sm" variant="outline" onClick={addCategory}>
                  <Plus className="h-3.5 w-3.5" />
                  Add category
                </Button>
              </div>

              {draft.categories.length === 0 && (
                <p className="text-sm text-muted-foreground">Add a category to start building the menu.</p>
              )}

              {draft.categories.map((category, categoryIndex) => (
                <div key={categoryIndex} className="space-y-3 rounded-xl border border-border/70 bg-background/40 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      value={category.emoji || ""}
                      onChange={(event) => updateCategory(categoryIndex, { emoji: event.target.value })}
                      maxLength={8}
                      className="h-9 w-14 text-center"
                      aria-label="Category emoji"
                    />
                    <Input
                      value={category.name || ""}
                      onChange={(event) => updateCategory(categoryIndex, { name: event.target.value })}
                      placeholder="Category name"
                      className="h-9 flex-1"
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => removeCategory(categoryIndex)}
                      aria-label="Remove category"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>

                  <div className="space-y-2">
                    {(category.commands || []).map((command, commandIndex) => (
                      <div key={commandIndex} className="flex flex-wrap items-center gap-2">
                        <Input
                          value={command.name || ""}
                          onChange={(event) => updateCommand(categoryIndex, commandIndex, { name: event.target.value })}
                          placeholder="command"
                          className="h-9 w-32 font-mono"
                        />
                        <Input
                          value={command.description || ""}
                          onChange={(event) =>
                            updateCommand(categoryIndex, commandIndex, { description: event.target.value })
                          }
                          placeholder="What it does"
                          className="h-9 flex-1"
                        />
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => removeCommand(categoryIndex, commandIndex)}
                          aria-label="Remove command"
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </div>
                    ))}
                    <Button size="sm" variant="ghost" onClick={() => addCommand(categoryIndex)}>
                      <Plus className="h-3.5 w-3.5" />
                      Add command
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => run("save", save)} disabled={busy !== ""}>
              {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save changes
            </Button>
            <Button className="btn-gradient" onClick={() => run("publish", publish)} disabled={busy !== ""}>
              {busy === "publish" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Publish menu
            </Button>
            <Button variant="ghost" onClick={() => run("reset", reset)} disabled={busy !== ""}>
              {busy === "reset" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
              Reset to default
            </Button>
          </div>
        </div>

        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card className="surface overflow-hidden">
            <CardContent className="p-0">
              <div className="border-b border-border/60 p-4">
                <p className="font-heading text-sm font-semibold">Live preview</p>
                <p className="text-xs text-muted-foreground">Exactly what .menu sends in WhatsApp</p>
              </div>
              <div className="bg-[#0b141a] p-4">
                <div className="rounded-xl rounded-tl-sm bg-[#202c33] p-3 text-[13px] leading-relaxed text-[#e9edef] shadow-lg">
                  {draft.image_url && (
                    <div className="mb-2 overflow-hidden rounded-lg bg-black/40">
                      <img src={draft.image_url} alt="Menu" className="max-h-40 w-full object-cover" />
                    </div>
                  )}
                  <pre className="whitespace-pre-wrap break-words font-body">{renderPreview(draft, prefix)}</pre>
                  <p className="mt-2 text-right text-[10px] text-[#8696a0]">
                    {new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}