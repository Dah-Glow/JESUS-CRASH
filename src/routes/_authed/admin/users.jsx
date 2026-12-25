import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CircleDollarSign, Search, ShieldOff, ShieldCheck, UserCog } from "lucide-react";
import { adminUpdateUser, adminUsers, adminAdjustCoins } from "@/lib/fns/admin";
import { EmptyState, PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { fmtDate, fmtNumber } from "@/lib/format";

export const Route = createFileRoute("/_authed/admin/users")({
  loader: () => adminUsers(),
  component: AdminUsers,
});

function AdminUsers() {
  const { users } = Route.useLoaderData();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(null);
  const [coinUser, setCoinUser] = useState(null);
  const [amount, setAmount] = useState("100");
  const [reason, setReason] = useState("Goodwill credit");
  const [error, setError] = useState("");

  const doUpdate = useServerFn(adminUpdateUser);
  const doCoins = useServerFn(adminAdjustCoins);

  const filtered = users.filter(
    (u) =>
      (u.email || "").toLowerCase().includes(query.toLowerCase()) ||
      (u.full_name || "").toLowerCase().includes(query.toLowerCase()),
  );

  const update = async (userId, patch) => {
    setBusy(userId);
    setError("");
    try {
      await doUpdate({ data: { userId, ...patch } });
      await router.invalidate();
    } catch (e) {
      setError(e?.message || "Update failed.");
    } finally {
      setBusy(null);
    }
  };

  const adjust = async () => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value === 0) {
      setError("Enter a non-zero amount.");
      return;
    }
    setBusy(coinUser.id);
    setError("");
    try {
      await doCoins({ data: { userId: coinUser.id, amount: Math.trunc(value), description: reason } });
      setCoinUser(null);
      await router.invalidate();
    } catch (e) {
      setError(e?.message || "Coin adjustment failed.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Users"
        title="User management"
        description="Search members, review their sessions and balances, suspend accounts and manage roles."
        actions={
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search email or name…"
              className="border-white/12 bg-white/[0.03] pl-9 text-white placeholder:text-white/25"
            />
          </div>
        }
      />

      {error && <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">{error}</div>}

      {filtered.length === 0 ? (
        <EmptyState icon={UserCog} title="No users found" description="Try a different search term." />
      ) : (
        <div className="surface overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[760px] text-left">
            <thead>
              <tr className="border-b border-white/8 text-[10.5px] uppercase tracking-wider text-white/35">
                <th className="px-4 py-3 font-medium">Member</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Sessions</th>
                <th className="px-4 py-3 font-medium">Coins</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {filtered.map((u) => (
                <tr key={u.id} className="text-[12.5px]">
                  <td className="px-4 py-3">
                    <p className="text-white/85">{u.full_name || u.email}</p>
                    <p className="text-[10.5px] text-white/30">{u.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <StatusPill status={u.status} />
                      <StatusPill status={u.role === "admin" ? "success" : "info"} label={u.role} />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-white/60">{u.connected}/{u.sessions}</td>
                  <td className="px-4 py-3 font-mono text-white/75">{fmtNumber(u.balance)}</td>
                  <td className="px-4 py-3 text-white/40">{fmtDate(u.joined)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Dialog open={coinUser?.id === u.id} onOpenChange={(o) => setCoinUser(o ? u : null)}>
                        <DialogTrigger asChild>
                          <Button size="sm" variant="outline" className="border-white/12 bg-white/[0.03] text-white/70">
                            <CircleDollarSign className="h-3.5 w-3.5" />
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="border-white/10 bg-[#0b0916]">
                          <DialogHeader>
                            <DialogTitle className="text-white">Adjust coins</DialogTitle>
                            <DialogDescription className="text-white/45">
                              {u.email} currently holds {fmtNumber(u.balance)} coins. Negative values deduct.
                            </DialogDescription>
                          </DialogHeader>
                          <div className="space-y-3">
                            <div>
                              <Label className="text-[11px] uppercase tracking-wider text-white/40">Amount</Label>
                              <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" className="mt-1.5 border-white/12 bg-white/[0.03] text-white" />
                            </div>
                            <div>
                              <Label className="text-[11px] uppercase tracking-wider text-white/40">Reason</Label>
                              <Input value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1.5 border-white/12 bg-white/[0.03] text-white" />
                            </div>
                          </div>
                          <DialogFooter>
                            <Button onClick={adjust} disabled={busy === u.id} className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
                              Apply
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>

                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy === u.id}
                        onClick={() => update(u.id, { status: u.status === "active" ? "suspended" : "active" })}
                        className="border-white/12 bg-white/[0.03] text-white/70"
                        title={u.status === "active" ? "Suspend account" : "Reactivate account"}
                      >
                        {u.status === "active" ? <ShieldOff className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy === u.id}
                        onClick={() => update(u.id, { role: u.role === "admin" ? "user" : "admin" })}
                        className="border-white/12 bg-white/[0.03] text-white/70"
                      >
                        {u.role === "admin" ? "Make user" : "Make admin"}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}