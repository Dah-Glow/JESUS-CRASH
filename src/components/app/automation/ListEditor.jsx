import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export default function ListEditor({ title, hint, placeholder, values, disabled, onSave }) {
  const joined = (values || []).join("\n");
  const [draft, setDraft] = useState(joined);

  useEffect(() => {
    setDraft(joined);
  }, [joined]);

  const rows = draft
    .split("\n")
    .map((row) => row.trim())
    .filter(Boolean);

  return (
    <div className="surface rounded-2xl p-4">
      <h2 className="font-display text-[14px] font-semibold text-white">{title}</h2>
      <p className="mt-1 text-[12px] leading-relaxed text-white/40">{hint}</p>
      <Textarea
        value={draft}
        rows={4}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        className="mt-3 border-white/10 bg-black/20 font-mono text-[12px] text-white/80 placeholder:text-white/25"
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-[11px] text-white/35">
          {rows.length} entr{rows.length === 1 ? "y" : "ies"}
        </span>
        <Button size="sm" disabled={disabled} onClick={() => onSave(rows)}>
          Save
        </Button>
      </div>
    </div>
  );
}