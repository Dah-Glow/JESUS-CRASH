import { useMemo, useState } from "react";
import { createFileRoute, useRouter, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Loader2, Search, Terminal, Trash2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { EmptyState } from "@/components/common/EmptyState";
import {
  deleteCustomCommand,
  listCommands,
  toggleCatalogCommand,
  toggleCustomCommand,
} from "@/lib/fns/commands";

export const Route = createFileRoute("/_authed/commands")({
  ssr: false,
  loader: () => listCommands(),
  head: () => ({ meta: [{ title: "Commands" }] }),
  component: CommandsPage,
});

const CATEGORIES = ["all", "general", "media", "utility", "fun", "admin"];

function CommandsPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const toggleCatalog = useServerFn(toggleCatalogCommand);
  const toggleCustom = useServerFn(toggleCustomCommand);
  const removeCustom = useServerFn(deleteCustomCommand);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const disabled = useMemo(() => new Set(data.disabled || []), [data.disabled]);

  const catalog = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (data.catalog || []).filter((command) => {
      const matchesCategory = category === "all" || command.category === category;
      const matchesTerm =
        !term ||
        command.name.toLowerCase().includes(term) ||
        command.key.toLowerCase().includes(term) ||
        (command.description || "").toLowerCase().includes(term);
      return matchesCategory && matchesTerm;
    });
  }, [data.catalog, query, category]);

  async function run(key, fn, payload) {
    setBusy(key);
    setError("");
    try {
      await fn({ data: payload });
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "That change could not be saved.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Commands"
        description="Turn built-in commands on or off, and manage the commands you created."
        eyebrow="Automation"
        actions={
          <Button asChild className="btn-gradient">
            <Link to="/command-builder">
              <Wand2 className="h-4 w-4" />
              Build a command
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Executions" value={data.stats?.total ?? 0} tone="grape" hint="All time" />
        <StatCard label="Successful" value={data.stats?.successCount ?? 0} tone="aqua" hint="Completed cleanly" />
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
          <TabsTrigger value="catalog">Built-in</TabsTrigger>
          <TabsTrigger value="custom">My commands</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="catalog" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search commands"
                className="h-10 pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((item) => (
                <Button
                  key={item}
                  size="sm"
                  variant={category === item ? "default" : "outline"}
                  onClick={() => setCategory(item)}
                  className="capitalize"
                >
                  {item}
                </Button>
              ))}
            </div>
          </div>

          <Card className="surface">
            <CardContent className="divide-y divide-border/60 p-0">
              {catalog.length === 0 && (
                <div className="p-6">
                  <EmptyState icon={Terminal} title="No commands match" description="Try a different search or category." />
                </div>
              )}
              {catalog.map((command) => {
                const enabled = !disabled.has(command.key);
                return (
                  <div key={command.id} className="flex flex-wrap items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-mono text-sm font-semibold">
                          {data.prefix}
                          {command.key}
                        </p>
                        <Badge variant="secondary" className="capitalize">
                          {command.category}
                        </Badge>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{command.description}</p>
                      {command.usage && <p className="mt-0.5 font-mono text-xs text-muted-foreground">{command.usage}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      {busy === `catalog:${command.key}` && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                      <Switch
                        checked={enabled}
                        disabled={busy !== ""}
                        onCheckedChange={(next) =>
                          run(`catalog:${command.key}`, toggleCatalog, { key: command.key, enabled: next })
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="custom" className="space-y-4">
          {data.custom?.length ? (
            <Card className="surface">
              <CardContent className="divide-y divide-border/60 p-0">
                {data.custom.map((command) => (
                  <div key={command.id} className="flex flex-wrap items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-mono text-sm font-semibold">
                          {command.prefix}
                          {command.name}
                        </p>
                        <Badge variant="secondary" className="capitalize">
                          {command.category}
                        </Badge>
                        <Badge variant="outline" className="capitalize">
                          {command.response_type}
                        </Badge>
                      </div>
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                        {command.response_type === "reaction"
                          ? `Reacts with ${command.reaction_emoji}`
                          : command.response_type === "image"
                            ? command.response_image_url
                            : command.response_text}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">Used {command.usage_count ?? 0} times</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={Boolean(command.enabled)}
                        disabled={busy !== ""}
                        onCheckedChange={(next) => run(`custom:${command.id}`, toggleCustom, { id: command.id, enabled: next })}
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={busy !== ""}
                        onClick={() => run(`delete:${command.id}`, removeCustom, { id: command.id })}
                        aria-label={`Delete ${command.name}`}
                      >
                        {busy === `delete:${command.id}` ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4 text-destructive" />
                        )}
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : (
            <EmptyState
              icon={Wand2}
              title="No custom commands yet"
              description="Create a command that replies with your own text, image or reaction."
              action={
                <Button asChild className="btn-gradient">
                  <Link to="/command-builder">Open the builder</Link>
                </Button>
              }
            />
          )}
        </TabsContent>

        <TabsContent value="history">
          <Card className="surface">
            <CardContent className="p-0">
              {data.executions?.length ? (
                <div className="divide-y divide-border/60">
                  {data.executions.map((row) => (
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
              ) : (
                <div className="p-6">
                  <EmptyState icon={Terminal} title="No executions yet" description="Command runs appear here once your bot answers in WhatsApp." />
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}