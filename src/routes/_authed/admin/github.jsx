import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/PageHeader";
import GithubPublishPanel from "@/components/admin/GithubPublishPanel";

export const Route = createFileRoute("/_authed/admin/github")({
  ssr: false,
  head: () => ({ meta: [{ title: "GitHub" }] }),
  component: AdminGithubPage,
});

function AdminGithubPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="GitHub"
        description="Publish project files straight to the connected repository. Secrets and WhatsApp sessions are never sent."
        eyebrow="Administration"
      />
      <GithubPublishPanel />
    </div>
  );
}