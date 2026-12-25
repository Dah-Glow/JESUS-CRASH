import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { PageHeader } from "@/components/common/PageHeader";
import { getProfilePage, updateProfile } from "@/lib/fns/account";

export const Route = createFileRoute("/_authed/profile")({
  ssr: false,
  loader: () => getProfilePage(),
  head: () => ({ meta: [{ title: "My Profile" }] }),
  component: ProfilePage,
});

function ProfilePage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const save = useServerFn(updateProfile);
  const profile = data.profile || {};

  const [form, setForm] = useState({
    username: profile.username || "",
    display_name: profile.display_name || "",
    bio: profile.bio || "",
    country: profile.country || "",
    timezone: profile.timezone || "UTC",
    avatar_url: profile.avatar_url || "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function set(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  const initials = (form.display_name || data.user?.full_name || form.username || "U")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await save({ data: form });
      toast.success("Profile updated");
      await router.invalidate();
    } catch (err) {
      setError(err?.message || "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="My Profile" description="Your account details and public identity on the platform." eyebrow="Activity" />

      {error && (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
        <Card className="surface">
          <CardContent className="space-y-4 p-6 text-center">
            <Avatar className="mx-auto h-20 w-20">
              {form.avatar_url && <AvatarImage src={form.avatar_url} alt={form.username} />}
              <AvatarFallback className="bg-gradient-to-br from-grape to-aqua text-lg font-bold text-white">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="font-heading text-lg font-semibold">{form.display_name || data.user?.full_name || form.username}</p>
              <p className="text-sm text-muted-foreground">{data.user?.email}</p>
            </div>
            <Badge variant="secondary" className="capitalize">
              {data.user?.role || "user"}
            </Badge>
            <dl className="grid grid-cols-2 gap-3 pt-2 text-left text-xs">
              <div>
                <dt className="text-muted-foreground">Coins</dt>
                <dd className="mt-0.5 font-semibold">{data.wallet?.balance ?? 0}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Sessions</dt>
                <dd className="mt-0.5 font-semibold">{data.sessions?.length ?? 0}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Referrals</dt>
                <dd className="mt-0.5 font-semibold">{data.referredCount ?? 0}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Member since</dt>
                <dd className="mt-0.5 font-semibold">
                  {data.user?.created_date
                    ? new Date(data.user.created_date).toLocaleDateString("en-US", { dateStyle: "medium" })
                    : "—"}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card className="surface">
          <CardContent className="p-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="username">Username</Label>
                  <Input id="username" value={form.username} onChange={(event) => set("username", event.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="display_name">Display name</Label>
                  <Input id="display_name" value={form.display_name} onChange={(event) => set("display_name", event.target.value)} maxLength={60} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="country">Country</Label>
                  <Input id="country" value={form.country} onChange={(event) => set("country", event.target.value)} maxLength={60} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="timezone">Timezone</Label>
                  <Input id="timezone" value={form.timezone} onChange={(event) => set("timezone", event.target.value)} maxLength={60} />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="avatar_url">Avatar URL</Label>
                  <Input id="avatar_url" value={form.avatar_url} onChange={(event) => set("avatar_url", event.target.value)} placeholder="https://…" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bio">Bio</Label>
                <Textarea id="bio" rows={3} maxLength={280} value={form.bio} onChange={(event) => set("bio", event.target.value)} />
              </div>
              <Button type="submit" className="btn-gradient" disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save profile
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}