import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, LogOut, Save } from "lucide-react";
import { getProfileData, saveProfile } from "@/lib/fns/user";
import { PageHeader, StatusPill } from "@/components/app/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/AuthContext";

export const Route = createFileRoute("/_authed/_app/profile")({
  loader: () => getProfileData(),
  component: ProfilePage,
});

const inputClass = "border-white/12 bg-white/[0.03] text-white placeholder:text-white/25";

function ProfilePage() {
  const { profile, user } = Route.useLoaderData();
  const { logout } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({
    display_name: profile.display_name || "",
    country: profile.country || "",
    phone: profile.phone || "",
    bio: profile.bio || "",
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const doSave = useServerFn(saveProfile);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const save = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await doSave({ data: form });
      setMessage("Profile updated.");
      await router.invalidate();
    } catch (e) {
      setError(e?.message || "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="Profile"
        description="Your identity across the platform. Email and role are managed by your sign-in provider and the operator."
        actions={
          <Button size="sm" onClick={save} disabled={busy} className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
            {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
            Save
          </Button>
        }
      />

      {error && <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">{error}</div>}
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200">
          <Check className="h-3.5 w-3.5" /> {message}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="surface rounded-2xl p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label className="text-[11px] uppercase tracking-wider text-white/40">Display name</Label>
              <Input value={form.display_name} onChange={(e) => set("display_name", e.target.value)} className={`mt-1.5 ${inputClass}`} />
            </div>
            <div>
              <Label className="text-[11px] uppercase tracking-wider text-white/40">Country</Label>
              <Input value={form.country} onChange={(e) => set("country", e.target.value)} placeholder="United States" className={`mt-1.5 ${inputClass}`} />
            </div>
            <div>
              <Label className="text-[11px] uppercase tracking-wider text-white/40">Contact number</Label>
              <Input value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="Optional" className={`mt-1.5 ${inputClass}`} />
            </div>
            <div>
              <Label className="text-[11px] uppercase tracking-wider text-white/40">Email</Label>
              <Input value={user.email || ""} readOnly className={`mt-1.5 ${inputClass} opacity-60`} />
            </div>
          </div>
          <div className="mt-4">
            <Label className="text-[11px] uppercase tracking-wider text-white/40">About you</Label>
            <Textarea value={form.bio} rows={3} onChange={(e) => set("bio", e.target.value)} placeholder="What do you run on WhatsApp?" className={`mt-1.5 ${inputClass}`} />
          </div>
        </div>

        <div className="space-y-4">
          <div className="surface rounded-2xl p-5">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-cyan-500 font-display text-sm font-semibold text-white">
                {(profile.display_name || user.email || "U").slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-white">{profile.display_name || user.full_name || "Member"}</p>
                <p className="truncate text-[11px] text-white/35">{user.email}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <StatusPill status={profile.status} />
              <StatusPill status={user.role === "admin" ? "success" : "info"} label={user.role === "admin" ? "administrator" : "member"} />
            </div>
          </div>

          <div className="surface rounded-2xl p-5">
            <p className="text-[11px] uppercase tracking-wider text-white/35">Session</p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-white/45">
              You stay signed in on this device until you sign out.
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => logout()}
              className="mt-4 w-full border-rose-400/25 bg-rose-500/10 text-rose-200 hover:bg-rose-500/15"
            >
              <LogOut className="mr-1.5 h-3.5 w-3.5" /> Sign out
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}