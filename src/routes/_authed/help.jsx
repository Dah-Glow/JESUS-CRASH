import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, LifeBuoy, QrCode, Server, Terminal, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { PageHeader } from "@/components/common/PageHeader";

export const Route = createFileRoute("/_authed/help")({
  head: () => ({ meta: [{ title: "Help Center" }] }),
  component: HelpPage,
});

const GUIDES = [
  { to: "/connect", icon: QrCode, title: "Link your number", body: "Generate a real pairing code and connect WhatsApp in a few taps." },
  { to: "/commands", icon: Terminal, title: "Manage commands", body: "Turn built-in commands on or off and review every execution." },
  { to: "/menu-editor", icon: BookOpen, title: "Design your menu", body: "Build the menu your bot sends, then publish it." },
  { to: "/wallet", icon: Wallet, title: "Earn coins", body: "Claim daily rewards, link a session, and refer friends." },
];

const FAQ = [
  {
    q: "The pairing code does not work. What should I do?",
    a: "Codes expire quickly. Generate a fresh one, then on your phone open WhatsApp → Settings → Linked Devices → Link a Device → Link with Phone Number and type the new code immediately.",
  },
  {
    q: "Why does my session show Disconnected?",
    a: "Either the device was unlinked from WhatsApp, or the connection dropped. Use Reconnect on My Sessions. If WhatsApp says the device was removed, link the number again.",
  },
  {
    q: "Are my WhatsApp credentials stored in this dashboard?",
    a: "No. Session credentials stay on the private WhatsApp service that runs the socket. The dashboard only stores the phone number, connection status and event history.",
  },
  {
    q: "Why do coins show only once per session?",
    a: "The session reward is issued exactly once per account, the first time a verified session connects. Reconnecting or refreshing never credits it again.",
  },
  {
    q: "Can I run more than one WhatsApp number?",
    a: "Each account runs one live session at a time. Linking a new number replaces the previous socket, and history is kept on My Sessions.",
  },
];

function HelpPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Help Center" description="Guides for connecting WhatsApp and running your bot." eyebrow="Activity" />

      <div className="grid gap-4 sm:grid-cols-2">
        {GUIDES.map((guide) => {
          const Icon = guide.icon;
          return (
            <Card key={guide.to} className="surface surface-hover">
              <CardContent className="space-y-3 p-5">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-aqua/15 text-aqua">
                  <Icon className="h-5 w-5" />
                </span>
                <p className="font-heading text-sm font-semibold">{guide.title}</p>
                <p className="text-sm text-muted-foreground">{guide.body}</p>
                <Button asChild size="sm" variant="outline">
                  <Link to={guide.to}>Open</Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="surface">
        <CardContent className="p-6">
          <p className="mb-2 font-heading text-sm font-semibold">Frequently asked</p>
          <Accordion type="single" collapsible className="w-full">
            {FAQ.map((item, index) => (
              <AccordionItem key={item.q} value={`item-${index}`}>
                <AccordionTrigger className="text-left text-sm">{item.q}</AccordionTrigger>
                <AccordionContent className="text-sm text-muted-foreground">{item.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </CardContent>
      </Card>

      <Card className="surface">
        <CardContent className="flex flex-wrap items-start gap-4 p-6">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-grape/15 text-grape">
            <Server className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-heading text-sm font-semibold">Running the WhatsApp service</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Pairing and messaging are handled by the persistent Node.js service in the project's whatsapp-backend folder.
              Deploy it to any always-on host, set its environment variables, then add WHATSAPP_BACKEND_URL and
              WHATSAPP_BACKEND_KEY in the app's Secrets so the dashboard can reach it.
            </p>
          </div>
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-magenta/15 text-magenta">
            <LifeBuoy className="h-5 w-5" />
          </span>
        </CardContent>
      </Card>
    </div>
  );
}