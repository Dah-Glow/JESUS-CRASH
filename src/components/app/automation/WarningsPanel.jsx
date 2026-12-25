import { Button } from "@/components/ui/button";

export default function WarningsPanel({ warnings, disabled, onClear }) {
  const groups = (warnings || []).filter((group) => group.users?.length);
  const total = groups.reduce((sum, group) => sum + group.users.length, 0);

  return (
    <div className="surface rounded-2xl p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[14px] font-semibold text-white">Warnings</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-white/40">
            Members warned by anti-badword, per group. Three warnings removes a member.
          </p>
        </div>
        <Button size="sm" variant="outline" disabled={disabled || !total} onClick={onClear}>
          Clear all
        </Button>
      </div>

      {!total ? (
        <p className="mt-4 text-[12px] text-white/35">No warnings recorded.</p>
      ) : (
        <div className="mt-3 max-h-64 space-y-2 overflow-y-auto scrollbar-thin pr-1">
          {groups.map((group) => (
            <div key={group.group} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <p className="text-[10.5px] uppercase tracking-wider text-white/40">
                {group.group.endsWith("@g.us") ? "Group" : "Chat"} · {group.group.split("@")[0]}
              </p>
              <ul className="mt-2 space-y-1">
                {group.users.map((user) => (
                  <li key={user.jid} className="flex items-center justify-between text-[12px] text-white/70">
                    <span>+{user.jid.split("@")[0].split(":")[0]}</span>
                    <span className="font-medium text-amber-300">{user.count}/3</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}