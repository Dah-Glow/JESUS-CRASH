import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CircleDollarSign, Search } from "lucide-react";
import { adminAdjustCoins, adminUsers } from "@/lib/fns/admin";
import { PageHeader, StatCard } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmtNumber } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/coins")({
  loader: () => adminUsers(),
  component: AdminCoins,
});

function AdminCoins() {
  const { users } = Route.useLoaderData();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [amount, setAmount] = useState("100");
  const [reason, setReason] = useState("Goodwill credit");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const doAdjust = useServerFn(adminAdjustCoins);

  const total = users.reduce((sum, u) => sum + (u.balance || 0), 0);
  const funded = users.filter((u) => (u.balance || 0) > 0).length;
  const filtered = users.filter((u) => (u.email || "").toLowerCase().includes(query.toLowerCase()));

  const submit = async () => {
    if (!selected) {
      setError("Choose a member first.");
      return;
    }
    const value = Number(amount);
    if (!Number.isFinite(value) || value === 0) {
      setError("Enter a non-zero amount.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await doAdjust({ data: { userId: selected, amount: Math.trunc(value), description: reason } });
      setMessage("Balance updated and the member was notified.");
      await router.invalidate();
    } catch (e) {
      setError(e?.message || "Adjustment failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Economy"
        title="Coin management"
        description="Coins are only ever written by the server. Every adjustment is recorded as a transaction and logged."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="In circulation" value={fmtNumber(total)} hint="Across all wallets" icon={CircleDollarSign} tint="violet" />
        <StatCard label="Funded wallets" value={fmtNumber(funded)} hint={`of ${users.length} members`} icon={CircleDollarSign} tint="cyan" />
        <StatCard label="Average" value={fmtNumber(users.length ? Math.round(total / users.length) : 0)} hint="Per member" icon={CircleDollarSign} tint="emerald" />
      </div>

      <div className="surface rounded-2xl p-5">
        <h2 className="font-display text-[14px] font-semibold text-white">Manual adjustment</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="text-[11px] uppercase tracking-wider text-white/40">Member</label>
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#0b0916] px-3 py-2.5 text-[13px] text-white/85"
            >
              <option value="">Select a member…</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.email} — {fmtNumber(u.balance)} coins
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-wider text-white/40">Amount</label>
            <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" className="mt-1.5 border-white/12 bg-white/[0.03] text-white" />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-wider text-white/40">Reason</label>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1.5 border-white/12 bg-white/[0.03] text-white" />
          </div>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Button onClick={submit} disabled={busy} className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
            Apply adjustment
          </Button>
          {message && <span className="text-[12px] text-emerald-300">{message}</span>}
          {error && <span className="text-[12px] text-rose-300">{error}</span>}
        </div>
      </div>

      <div className="surface overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-white/8 px-5 py-3.5">
          <h2 className="font-display text-[14px] font-semibold text-white">Wallets</h2>
          <div className="relative w-48">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search…"
              className="border-white/12 bg-white/[0.03] pl-9 text-[12px] text-white placeholder:text-white/25"
            />
          </div>
        </div>
        <div className="divide-y divide-white/6">
          {filtered.map((u) => (
            <div key={u.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="truncate text-[12.5px] text-white/85">{u.email}</p>
                <p className="text-[10.5px] text-white/30">{u.sessions} sessions · {u.connected} connected</p>
              </div>
              <p className="font-mono text-[12.5px] text-white/75">{fmtNumber(u.balance)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}