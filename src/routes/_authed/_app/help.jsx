import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, KeyRound, LifeBuoy, Server, ShieldCheck, Terminal } from "lucide-react";
import { PageHeader } from "@/components/app/ui-bits";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/_app/help")({
  component: HelpPage,
});

const TOPICS = [
  {
    icon: Server,
    title: "Deploy the WhatsApp backend",
    body: "The Baileys service lives in the whatsapp-backend folder. Deploy it to Render as a Web Service with a persistent disk mounted at /data.",
  },
  {
    icon: KeyRound,
    title: "Connect the two services",
    body: "Set WHATSAPP_BACKEND_URL and WHATSAPP_BACKEND_SECRET in this app's secrets, and the same secret on Render. The dashboard then talks to it server-to-server.",
  },
  {
    icon: Terminal,
    title: "Run your first command",
    body: "Connect a number, then send .menu from another phone to that number, or from the linked account's Message yourself chat. The bot replies with your published menu.",
  },
  {
    icon: ShieldCheck,
    title: "Keep sessions healthy",
    body: "If WhatsApp logs the device out, reconnect from My Sessions. Health turns amber when a session drops.",
  },
];

const FAQS = [
  {
    q: "Why does the QR code keep expiring?",
    a: "WhatsApp rotates QR codes every 20–60 seconds. Tap Refresh code to get a fresh one, or switch to the pairing code method.",
  },
  {
    q: "Can I create my own commands?",
    a: "No. The catalogue is curated by the platform owner so a single bad command can't compromise a session. You can enable, disable and describe commands.",
  },
  {
    q: "Where are my credentials stored?",
    a: "On the persistent backend disk. They are never sent to the browser, never emailed and never posted to a chat.",
  },
  {
    q: "How do coins work?",
    a: "200 on sign-up and 50 for the first verified session, both credited server-side. Reconnecting an existing session never pays twice.",
  },
];

function HelpPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Support"
        title="Help center"
        description="Setup guides, answers and the fastest way to get a session online."
        actions={
          <Button asChild size="sm" className="bg-gradient-to-r from-violet-600 to-cyan-500 text-white">
            <Link to="/connect"><LifeBuoy className="mr-1.5 h-3.5 w-3.5" /> Connect a number</Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2">
        {TOPICS.map(({ icon: Icon, title, body }) => (
          <div key={title} className="surface rounded-2xl p-5">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-cyan-300">
              <Icon className="h-4 w-4" />
            </span>
            <p className="mt-3.5 font-display text-[13.5px] font-semibold text-white">{title}</p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-white/45">{body}</p>
          </div>
        ))}
      </div>

      <div className="surface rounded-2xl p-5">
        <div className="mb-2 flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-violet-300" />
          <h2 className="font-display text-[14px] font-semibold text-white">Common questions</h2>
        </div>
        <Accordion type="single" collapsible className="mt-2">
          {FAQS.map((f, i) => (
            <AccordionItem key={f.q} value={`h-${i}`} className="border-b border-white/6 last:border-0">
              <AccordionTrigger className="py-3 text-left text-[13px] font-medium text-white/85 hover:no-underline">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="pb-3 text-[12.5px] leading-relaxed text-white/45">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </div>
  );
}