import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LandingFeatures } from "@/components/public/LandingFeatures";
import { LandingFlow } from "@/components/public/LandingFlow";
import { LandingHero } from "@/components/public/LandingHero";

export const Route = createFileRoute("/_site/")({
  head: () => ({
    meta: [
      { title: "Jesus Crash V2 — WhatsApp bot command center" },
      {
        name: "description",
        content:
          "Link your WhatsApp number with a real pairing code, run commands 24/7, design menus and earn coins — all from one dashboard.",
      },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  return (
    <>
      <LandingHero />
      <LandingFeatures />
      <LandingFlow />

      <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
        <div className="relative overflow-hidden rounded-2xl border border-grape/30 bg-gradient-to-br from-grape/20 via-magenta/10 to-aqua/20 p-8 text-center sm:p-12">
          <div className="pointer-events-none absolute inset-0 grid-lines opacity-20" aria-hidden="true" />
          <h2 className="relative font-heading text-2xl font-bold tracking-tight sm:text-3xl">
            Ready to put your bot online?
          </h2>
          <p className="relative mx-auto mt-3 max-w-xl text-sm text-muted-foreground sm:text-base">
            Create an account, link a number in under a minute, and watch your commands answer on their own.
          </p>
          <div className="relative mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="btn-gradient h-12 w-full gap-2 border-0 px-7 sm:w-auto">
              <Link to="/register" search={{ returnTo: "/dashboard" }}>
                Get started free <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 w-full px-7 sm:w-auto">
              <Link to="/login" search={{ returnTo: "/dashboard" }}>
                I already have an account
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
