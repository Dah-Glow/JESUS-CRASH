import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LandingFeatures } from "@/components/public/LandingFeatures";
import { LandingFlow } from "@/components/public/LandingFlow";

export const Route = createFileRoute("/_site/features")({
  head: () => ({
    meta: [
      { title: "Features · Jesus Crash V2" },
      {
        name: "description",
        content:
          "WhatsApp pairing, always-on sessions, a command engine, menu builder, plugins and coin rewards in one dashboard.",
      },
    ],
  }),
  component: FeaturesPage,
});

function FeaturesPage() {
  return (
    <>
      <section className="mx-auto w-full max-w-6xl px-4 pt-14 sm:px-6 sm:pt-20">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-grape">Features</p>
        <h1 className="mt-3 max-w-3xl font-heading text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
          A complete toolkit for <span className="gradient-text">WhatsApp automation</span>
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Everything a bot operator needs: a real connection, a command engine you control, a menu your users actually
          read, and rewards that keep them coming back.
        </p>
        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg" className="btn-gradient h-11 gap-2 border-0 px-6">
            <Link to="/register" search={{ returnTo: "/dashboard" }}>
              Get started <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-11 px-6">
            <Link to="/docs">Read the docs</Link>
          </Button>
        </div>
      </section>

      <LandingFeatures />
      <LandingFlow />
    </>
  );
}