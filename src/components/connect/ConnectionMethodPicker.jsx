import { Check, KeyRound, QrCode } from "lucide-react";

const OPTIONS = [
  {
    key: "qr",
    icon: QrCode,
    title: "Scan QR code",
    subtitle: "Fastest way to link",
    accent: "from-grape/20 via-magenta/10 to-transparent",
    ring: "border-grape/60",
    points: ["Open WhatsApp → Linked Devices", "Choose Link a Device", "Scan the code shown here"],
  },
  {
    key: "pair",
    icon: KeyRound,
    title: "Link with phone number",
    subtitle: "No camera needed",
    accent: "from-aqua/20 via-azure/10 to-transparent",
    ring: "border-aqua/60",
    points: ["Pick your country and number", "We show an 8-character code", "Type it in WhatsApp instead of scanning"],
  },
];

export default function ConnectionMethodPicker({ value, onSelect, disabled }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {OPTIONS.map((option) => {
        const Icon = option.icon;
        const active = value === option.key;
        return (
          <button
            key={option.key}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(option.key)}
            className={`group relative overflow-hidden rounded-2xl border bg-gradient-to-br p-5 text-left transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-60 ${
              option.accent
            } ${active ? `${option.ring} shadow-[0_18px_40px_-24px_hsl(var(--grape)/0.7)]` : "border-border/80 hover:border-grape/40"}`}
          >
            <div className="flex items-center justify-between">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-background/70 text-foreground">
                <Icon className="h-5 w-5" />
              </span>
              {active && (
                <span className="grid h-6 w-6 place-items-center rounded-full bg-grape text-primary-foreground">
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
            <p className="mt-4 font-heading text-base font-semibold">{option.title}</p>
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{option.subtitle}</p>
            <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
              {option.points.map((point) => (
                <li key={point} className="flex gap-2">
                  <span className="text-grape">•</span>
                  {point}
                </li>
              ))}
            </ul>
          </button>
        );
      })}
    </div>
  );
}