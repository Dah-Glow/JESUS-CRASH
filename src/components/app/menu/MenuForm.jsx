import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

const CATEGORY_LABELS = {
  menu: "Menu",
  general: "General",
  utility: "Utility",
  group: "Group",
  media: "Media",
  tools: "Tools",
};

function Field({ label, hint, children }) {
  return (
    <div>
      <Label className="text-[11px] uppercase tracking-wider text-white/40">{label}</Label>
      <div className="mt-1.5">{children}</div>
      {hint && <p className="mt-1 text-[10.5px] text-white/25">{hint}</p>}
    </div>
  );
}

const inputClass = "border-white/12 bg-white/[0.03] text-white placeholder:text-white/25";

export default function MenuForm({ config, onChange, commands }) {
  const set = (key, value) => onChange({ ...config, [key]: value });
  const hidden = config.hiddenCommands || [];
  const descriptions = config.descriptions || {};

  const toggleCommand = (name) => {
    const next = hidden.includes(name) ? hidden.filter((n) => n !== name) : [...hidden, name];
    onChange({ ...config, hiddenCommands: next });
  };

  const setDescription = (name, value) => {
    onChange({ ...config, descriptions: { ...descriptions, [name]: value } });
  };

  const grouped = (commands || []).reduce((acc, c) => {
    const key = c.category || "general";
    (acc[key] ||= []).push(c);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Bot name">
          <Input value={config.botName || ""} onChange={(e) => set("botName", e.target.value)} className={inputClass} />
        </Field>
        <Field label="Owner name">
          <Input value={config.ownerName || ""} onChange={(e) => set("ownerName", e.target.value)} className={inputClass} />
        </Field>
        <Field label="Command prefix">
          <Input
            value={config.prefix || "."}
            maxLength={3}
            onChange={(e) => set("prefix", e.target.value)}
            className={cn(inputClass, "w-24")}
          />
        </Field>
        <Field label="Menu title">
          <Input value={config.title || ""} onChange={(e) => set("title", e.target.value)} className={inputClass} />
        </Field>
      </div>

      <Field label="Menu image URL" hint="Shown above the menu in WhatsApp. Leave empty for a text-only menu.">
        <Input
          value={config.imageUrl || ""}
          onChange={(e) => set("imageUrl", e.target.value)}
          placeholder="https://…"
          className={inputClass}
        />
      </Field>

      <Field label="Footer">
        <Input value={config.footer || ""} onChange={(e) => set("footer", e.target.value)} className={inputClass} />
      </Field>

      <Field label="Bot description">
        <Textarea
          value={config.description || ""}
          onChange={(e) => set("description", e.target.value)}
          rows={2}
          className={inputClass}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Welcome message">
          <Textarea
            value={config.welcomeMessage || ""}
            onChange={(e) => set("welcomeMessage", e.target.value)}
            rows={3}
            className={inputClass}
          />
        </Field>
        <Field label="Group rules">
          <Textarea
            value={config.groupRules || ""}
            onChange={(e) => set("groupRules", e.target.value)}
            rows={3}
            className={inputClass}
          />
        </Field>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-wider text-white/40">Commands in the menu</p>
        <p className="mt-1 text-[11px] text-white/25">
          Unchecked commands stay installed but disappear from the published menu.
        </p>
        <div className="mt-3 space-y-4">
          {Object.entries(grouped).map(([category, items]) => (
            <div key={category}>
              <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-violet-300/70">
                {CATEGORY_LABELS[category] || category}
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {items.map((c) => {
                  const visible = !hidden.includes(c.name);
                  return (
                    <div
                      key={c.id}
                      className={cn(
                        "flex items-start gap-2.5 rounded-xl border p-2.5 transition-colors",
                        visible ? "border-white/10 bg-white/[0.03]" : "border-white/5 bg-transparent opacity-60",
                      )}
                    >
                      <Checkbox
                        checked={visible}
                        onCheckedChange={() => toggleCommand(c.name)}
                        className="mt-0.5 border-white/25 data-[state=checked]:bg-violet-500"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[12px] text-white/85">.{c.name}</p>
                        <input
                          value={descriptions[c.name] ?? ""}
                          onChange={(e) => setDescription(c.name, e.target.value)}
                          placeholder={c.description || "Description"}
                          className="mt-1 w-full border-0 border-b border-white/8 bg-transparent px-0 py-0.5 text-[11px] text-white/50 placeholder:text-white/20 focus:border-violet-400/50 focus:outline-none focus:ring-0"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}