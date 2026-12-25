import { createFileRoute } from "@tanstack/react-router";
import AdminShell from "@/components/app/AdminShell";

export const Route = createFileRoute("/_authed/admin")({
  component: AdminShell,
});