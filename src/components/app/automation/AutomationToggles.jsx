import { Switch } from "@/components/ui/switch";

const ROWS = [
  {
    key: "autotyping",
    label: "Auto typing",
    hint: "Shows the WhatsApp typing indicator while the bot prepares a reply.",
  },
  { key: "autoread", label: "Auto read", hint: "Marks incoming messages as read as soon as they arrive." },
  { key: "autostatus", label: "Auto status view", hint: "Views the status updates this account is allowed to see." },
  { key: "autostatusReact", label: "Auto status reaction", hint: "Reacts with ❤️ to each status, once per status." },
  {
    key: "antibadword",
    label: "Anti-badword",
    hint: "Warns on a banned word, removes the member on the third warning.",
  },
  {
    key: "privateMode",
    label: "Private mode",
    hint: "Only the owner, sudo users and paired numbers get an answer.",
  },
];

export default function AutomationToggles({ automations, disabled, onToggle }) {
  return (
    <div className="surface rounded-2xl p-4">
      <h2 className="font-display text-[14px] font-semibold text-white">Automations</h2>
      <p className="mt-1 text-[12px] leading-relaxed text-white/40">
        Applied to the live session immediately and kept across restarts.
      </p>
      <div className="mt-3 divide-y divide-white/5">
        {ROWS.map((row) => (
          <div key={row.key} className="flex items-start justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-white">{row.label}</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-white/40">{row.hint}</p>
            </div>
            <Switch
              checked={Boolean(automations?.[row.key])}
              disabled={disabled}
              onCheckedChange={(value) => onToggle(row.key, value)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}