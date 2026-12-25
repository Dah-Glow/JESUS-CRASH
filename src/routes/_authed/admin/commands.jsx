import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Save, Trash2 } from "lucide-react";
import { adminDeleteCommand, adminSaveCommand } from "@/lib/fns/admin";
import { listCommands } from "@/lib/fns/user";
import { PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { fmtNumber } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/commands")({
  loader: () => listCommands(),
  component: AdminCommands,
});

const EMPTY = {
  name: "",
  description: "",
  category: "general",
  usage: "",
  permission: "everyone",
  enabled: true,
};

function AdminCommands() {
  const { commands } = Route.useLoaderData();
  const router = useRouter();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const doSave = useServerFn(adminSaveCommand);
  const doDelete = useServerFn(adminDeleteCommand);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await doSave({
        data: {
          id: form.id,
          name: form.name.replace(/^\./, "").trim(),
          description: form.description,
          category: form.category,
          usage: form.usage,
          permission: form.permission,
          enabled: Boolean(form.enabled),
        },
      });
      setForm(EMPTY);
      await router.invalidate();
    } catch (e) {
      setError(e?.message || "Could not save this command.");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (c) => {
    setBusy(true);
    try {
      await doSave({
        data: {
          id: c.id,
          name: c.name,
          description: c.description,
          category: c.category,
          usage: c.usage,
          permission: c.permission,
          enabled: !c.enabled,
        },
      });
      await router.invalidate();
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    setBusy(true);
    try {
      await doDelete({ data: { id } });
      await router.invalidate();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Catalogue"
        title="Command center"
        description="The official command set executed by every session. Add, edit, enable or disable — the backend engine reads this catalogue."
      />

      {error && <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">{error}</div>}

      <div className="surface rounded-2xl p-5">
        <h2 className="font-display text-[14px] font-semibold text-white">{form.id ? "Edit command" : "New command"}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Input placeholder="name (without dot)" value={form.name} onChange={(e) => set("name", e.target.value)} className="border-white/12 bg-white/[0.03] font-mono text-white placeholder:text-white/25" />
          <Input placeholder="usage, e.g. .translate <lang> <text>" value={form.usage} onChange={(e) => set("usage", e.target.value)} className="border-white/12 bg-white/[0.03] text-white placeholder:text-white/25" />
          <select value={form.category} onChange={(e) => set("category", e.target.value)} className="rounded-xl border border-white/12 bg-[#0b0916] px-3 py-2.5 text-[13px] text-white/85">
            {["general", "utility", "group", "media", "tools", "menu"].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select value={form.permission} onChange={(e) => set("permission", e.target.value)} className="rounded-xl border border-white/12 bg-[#0b0916] px-3 py-2.5 text-[13px] text-white/85">
            {["everyone", "admin", "owner"].map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
        <Textarea placeholder="Description" value={form.description} onChange={(e) => set("description", e.target.value)} rows={2} className="mt-3 border-white/12 bg-white/[0.03] text-white placeholder:text-white/25" />
        <div className="mt-4 flex items-center justify-between">
          <label className="flex items-center gap-2 text-[12px] text-white/55">
            <Switch checked={Boolean(form.enabled)} onCheckedChange={(v) => set("enabled", v)} /> Enabled
          </label>
          <div className="flex gap-2">
            {form.id && (
              <Button variant="outline" onClick={() => setForm(EMPTY)} className="border-white/12 bg-white/[0.03] text-white/70">Cancel</Button>
            )}
            <Button onClick={save} disabled={busy || !form.name || !form.description} className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
              {form.id ? <Save className="mr-1.5 h-3.5 w-3.5" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}
              {form.id ? "Save command" : "Add command"}
            </Button>
          </div>
        </div>
      </div>

      <div className="surface overflow-x-auto rounded-2xl">
        <table className="w-full min-w-[720px] text-left">
          <thead>
            <tr className="border-b border-white/8 text-[10.5px] uppercase tracking-wider text-white/35">
              <th className="px-4 py-3 font-medium">Command</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Permission</th>
              <th className="px-4 py-3 font-medium">Runs</th>
              <th className="px-4 py-3 font-medium">State</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {commands.map((c) => (
              <tr key={c.id} className="text-[12.5px]">
                <td className="px-4 py-3">
                  <p className="font-mono text-violet-200">.{c.name}</p>
                  <p className="max-w-xs truncate text-[10.5px] text-white/30">{c.description}</p>
                </td>
                <td className="px-4 py-3 capitalize text-white/55">{c.category}</td>
                <td className="px-4 py-3 capitalize text-white/55">{c.permission}</td>
                <td className="px-4 py-3 font-mono text-white/60">{fmtNumber(c.execution_count)}</td>
                <td className="px-4 py-3"><StatusPill status={c.enabled ? "active" : "disconnected"} label={c.enabled ? "enabled" : "disabled"} /></td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => setForm(c)} className="border-white/12 bg-white/[0.03] text-white/70">Edit</Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => toggle(c)} className="border-white/12 bg-white/[0.03] text-white/70">
                      {c.enabled ? "Disable" : "Enable"}
                    </Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => remove(c.id)} className="border-rose-400/25 bg-rose-500/10 text-rose-200">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}