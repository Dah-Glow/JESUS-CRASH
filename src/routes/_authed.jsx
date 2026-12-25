import { Outlet, createFileRoute, useRouterState } from "@tanstack/react-router";
import { AuthGateError, requireSignedIn } from "@/components/auth/AuthGate";
import { AppShell } from "@/components/layout/AppShell";

export const Route = createFileRoute("/_authed")({
  ssr: false,
  beforeLoad: requireSignedIn,
  errorComponent: AuthGateError,
  component: AuthedLayout,
});

function AuthedLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  // The admin console is its own workspace: it renders AdminShell with a
  // separate sidebar instead of the regular app chrome.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return <Outlet />;

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}