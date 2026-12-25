import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const FAQS = [
  {
    q: "How do I connect my WhatsApp number?",
    a: "Open Connect WhatsApp and choose QR code or pairing code. Scan the live code from WhatsApp → Linked devices, or type the 8-character code on your phone. The session flips to connected as soon as WhatsApp confirms it.",
  },
  {
    q: "Can I run more than one number?",
    a: "Yes. Every session is separate: its own name, its own credentials, its own status. Most operators run a main business number alongside a support or community number.",
  },
  {
    q: "Are my session credentials safe?",
    a: "Auth files never leave the backend and are never sent to a chat or shown in the dashboard. The browser only receives status and masked numbers.",
  },
  {
    q: "Can users create their own JavaScript commands?",
    a: "No. The command catalogue is controlled by the platform owner, so a single bad command can't compromise a session. You enable, disable and configure permissions.",
  },
  {
    q: "What are coins for?",
    a: "Coins are the platform's reward balance. New accounts start with 200, and the first verified session on an account earns 50 more — once, server-validated. Reconnecting never pays twice.",
  },
  {
    q: "Does the bot keep working when I close the tab?",
    a: "Yes. Sessions run on the persistent WhatsApp backend, not in your browser. Your dashboard is just the control room.",
  },
];

export default function Faq() {
  return (
    <section id="faq" className="relative border-t border-white/8 py-20 lg:py-28">
      <div className="mx-auto w-full max-w-3xl px-5 lg:px-8">
        <div className="text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-violet-300/80">FAQ</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Questions, answered
          </h2>
        </div>

        <Accordion type="single" collapsible className="mt-10 space-y-3">
          {FAQS.map((f, i) => (
            <AccordionItem
              key={f.q}
              value={`item-${i}`}
              className="surface rounded-xl border-b-0 px-5"
            >
              <AccordionTrigger className="py-4 text-left font-display text-[14px] font-medium text-white/90 hover:no-underline">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="pb-4 text-[13px] leading-relaxed text-white/45">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}