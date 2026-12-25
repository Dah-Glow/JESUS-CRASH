import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AdminShell, AdminsOnly } from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/AuthContext";

export const Route = createFileRoute("/_authed/admin")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin Console" }] }),
  component: AdminLayout,
});

function AdminLayout() {
  const { user, isLoadingAuth } = useAuth();

  if (isLoadingAuth) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-muted-foreground">Checking your access…</p>
      </div>
    );
  }

  if (user?.role !== "admin") return <AdminsOnly />;

  return (
    <AdminShell>
      <Outlet />
    </AdminShell>
  );
}