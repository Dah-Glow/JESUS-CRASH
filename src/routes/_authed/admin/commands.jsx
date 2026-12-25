import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Loader2, Save, Terminal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { EmptyState } from "@/components/common/EmptyState";
import { AdminsOnly } from "@/components/admin/AdminShell";
import { adminCommandCenter, adminSaveCommandEntry } from "@/lib/fns/adminCommands";

export const Route = createFileRoute("/_authed/admin/commands")({
  ssr: false,
  loader: async () => {
    try {
      return { data: await adminCommandCenter(), forbidden: false };
    } catch (error) {
      if (error?.status === 403) return { data: null, forbidden: true };
      throw error;
    }
  },
  head: () => ({ meta: [{ title: "Command center" }] }),
  component: AdminCommandsPage,
});

function AdminCommandsPage() {
  const { data, forbidden } = Route.useLoaderData();
  const router = useRouter();
  const saveEntry = useServerFn(adminSaveCommandEntry);

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (forbidden) return <AdminsOnly />;

  function openEdit(command) {
    setEditing(command);
    setForm({
      name: command.name || "",
      category: command.category || "general",
      description: command.description || "",
      usage: command.usage || "",
      sort_order: Number(command.sort_order || 0),
    });
  }

  async function handleSave(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await saveEntry({ data: { id: editing.id, ...form } });
      toast.success("Command updated — publish your menu to show it in WhatsApp");
      setEditing(null);
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "Could not save that command.");
    } finally {
      setBusy(false);
    }
  }

  const catalog = data.catalog || [];
  const executions = data.executions || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Command center"
        description="The official catalogue every bot answers to. Descriptions here feed the WhatsApp menu."
        eyebrow="Administration"
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Catalogue" value={catalog.length} tone="grape" hint="Official commands" />
        <StatCard label="Executions" value={data.stats?.total ?? 0} tone="aqua" hint="All users" />
        <StatCard label="Errors" value={data.stats?.errorCount ?? 0} tone="magenta" hint="Need attention" />
      </div>

      {error && (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="catalog" className="space-y-4">
        <TabsList>
          <TabsTrigger value="catalog">Catalogue</TabsTrigger>
          <TabsTrigger value="executions">Executions</TabsTrigger>
        </TabsList>

        <TabsContent value="catalog">
          <Card className="surface">
            <CardContent className="divide-y divide-border/60 p-0">
              {catalog.length === 0 && (
                <div className="p-6">
                  <EmptyState icon={Terminal} title="No catalogue yet" description="Commands appear here once they are registered." />
                </div>
              )}
              {catalog.map((command) => (
                <div key={command.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-sm font-semibold">.{command.key}</p>
                      <Badge variant="secondary" className="capitalize">
                        {command.category}
                      </Badge>
                      {command.safe === false && <Badge variant="destructive">unsafe</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{command.description || "No description yet"}</p>
                    {command.usage && <p className="font-mono text-xs text-muted-foreground">{command.usage}</p>}
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openEdit(command)}>
                    Edit
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="executions">
          <Card className="surface">
            <CardContent className="p-0">
              {executions.length === 0 ? (
                <div className="p-6">
                  <EmptyState icon={Terminal} title="No executions yet" description="Runs appear here as soon as a bot answers." />
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {executions.map((row) => (
                    <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                      <div className="min-w-0">
                        <p className="font-mono text-sm">{row.command_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {row.chat_type || "unknown"} · {row.duration_ms ?? 0}ms ·{" "}
                          {new Date(row.created_date).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                        </p>
                        {row.error_message && <p className="mt-1 text-xs text-destructive">{row.error_message}</p>}
                      </div>
                      <Badge variant={row.status === "success" ? "default" : "destructive"}>{row.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit {editing ? `.${editing.key}` : "command"}</DialogTitle>
          </DialogHeader>
          {form && (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="command_name">Display name</Label>
                <Input
                  id="command_name"
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="command_category">Category</Label>
                <Select value={form.category} onValueChange={(value) => setForm((current) => ({ ...current, category: value }))}>
                  <SelectTrigger id="command_category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["general", "media", "utility", "fun", "admin"].map((value) => (
                      <SelectItem key={value} value={value} className="capitalize">
                        {value}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="command_description">Description</Label>
                <Textarea
                  id="command_description"
                  rows={3}
                  maxLength={200}
                  value={form.description}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="command_usage">Usage</Label>
                <Input
                  id="command_usage"
                  value={form.usage}
                  onChange={(event) => setForm((current) => ({ ...current, usage: event.target.value }))}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit" className="btn-gradient" disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save command
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}