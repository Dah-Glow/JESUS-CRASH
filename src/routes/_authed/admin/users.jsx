import { useMemo, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/PageHeader";
import { AdminsOnly } from "@/components/admin/AdminShell";
import { adminAdjustCoins, adminOverview, adminUpdateUser } from "@/lib/fns/admin";

export const Route = createFileRoute("/_authed/admin/users")({
  ssr: false,
  loader: async () => {
    try {
      return { data: await adminOverview(), forbidden: false };
    } catch (error) {
      if (error?.status === 403) return { data: null, forbidden: true };
      throw error;
    }
  },
  head: () => ({ meta: [{ title: "Users & coins" }] }),
  component: AdminUsersPage,
});

function AdminUsersPage() {
  const { data, forbidden } = Route.useLoaderData();
  const router = useRouter();
  const adjust = useServerFn(adminAdjustCoins);
  const updateUser = useServerFn(adminUpdateUser);

  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [coinTarget, setCoinTarget] = useState(null);
  const [coinForm, setCoinForm] = useState({ amount: "", note: "" });

  const users = data?.users || [];
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return users;
    return users.filter(
      (row) =>
        (row.email || "").toLowerCase().includes(term) ||
        (row.full_name || "").toLowerCase().includes(term) ||
        (row.username || "").toLowerCase().includes(term)
    );
  }, [users, query]);

  if (forbidden) return <AdminsOnly />;

  async function run(key, fn, payload) {
    setBusy(key);
    setError("");
    try {
      await fn({ data: payload });
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "That action failed.");
    } finally {
      setBusy("");
    }
  }

  async function handleAdjust(event) {
    event.preventDefault();
    const amount = Number(coinForm.amount);
    if (!Number.isFinite(amount) || amount === 0) {
      setError("Enter a positive or negative whole number of coins.");
      return;
    }
    await run("coins", adjust, {
      user_id: coinTarget.id,
      amount: Math.trunc(amount),
      note: coinForm.note || undefined,
    });
    setCoinTarget(null);
    setCoinForm({ amount: "", note: "" });
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Users & coins" description="Roles, suspensions and coin balances." eyebrow="Administration" />

      {error && (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search users" className="h-10 pl-9" />
      </div>

      <Card className="surface">
        <CardContent className="divide-y divide-border/60 p-0">
          {filtered.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{row.full_name || row.email}</p>
                  <Badge variant="secondary" className="capitalize">
                    {row.role}
                  </Badge>
                  {row.suspended && <Badge variant="destructive">Suspended</Badge>}
                </div>
                <p className="text-xs text-muted-foreground">
                  {row.email} · {row.username || "no username"} · {row.sessions} session(s) · {row.balance} coins
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={row.role}
                  onValueChange={(value) => run(`role:${row.id}`, updateUser, { user_id: row.id, role: value })}
                >
                  <SelectTrigger className="h-8 w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">User</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </Select>
                <Button size="sm" variant="outline" onClick={() => setCoinTarget(row)}>
                  Coins
                </Button>
                <Button
                  size="sm"
                  variant={row.suspended ? "default" : "destructive"}
                  disabled={busy !== ""}
                  onClick={() => run(`suspend:${row.id}`, updateUser, { user_id: row.id, suspended: !row.suspended })}
                >
                  {busy === `suspend:${row.id}` && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {row.suspended ? "Reactivate" : "Suspend"}
                </Button>
              </div>
            </div>
          ))}
          {filtered.length === 0 && <p className="p-6 text-sm text-muted-foreground">No users match that search.</p>}
        </CardContent>
      </Card>

      <Dialog open={Boolean(coinTarget)} onOpenChange={(open) => !open && setCoinTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adjust coins</DialogTitle>
            <DialogDescription>
              {coinTarget ? `${coinTarget.full_name || coinTarget.email} · current balance ${coinTarget.balance}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAdjust} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="amount">Amount</Label>
              <Input
                id="amount"
                type="number"
                value={coinForm.amount}
                onChange={(event) => setCoinForm((current) => ({ ...current, amount: event.target.value }))}
                placeholder="e.g. 100 or -50"
              />
              <p className="text-xs text-muted-foreground">Negative values deduct coins.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="note">Note</Label>
              <Input
                id="note"
                value={coinForm.note}
                onChange={(event) => setCoinForm((current) => ({ ...current, note: event.target.value }))}
                placeholder="Reason for this adjustment"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setCoinTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" className="btn-gradient" disabled={busy !== ""}>
                {busy === "coins" && <Loader2 className="h-4 w-4 animate-spin" />}
                Apply
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}