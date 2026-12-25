// Full-screen card shared by the auth pages; it sets its own color tokens so it stays readable under any theme.
export function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] text-foreground">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid-lines opacity-[0.35]" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full bg-grape/25 blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -right-24 h-96 w-96 rounded-full bg-aqua/15 blur-[130px]"
      />

      <div className="relative z-10 w-full max-w-md animate-fade-up">
        <div className="mb-8 text-center">
          <div className="mb-5 flex justify-center">
            <div className="relative grid h-16 w-16 place-items-center rounded-2xl bg-[linear-gradient(140deg,hsl(var(--grape))_0%,hsl(var(--magenta))_55%,hsl(var(--aqua))_100%)] shadow-[0_18px_40px_-16px_hsl(var(--grape)/0.95)]">
              <Icon className="h-7 w-7 text-white" aria-hidden="true" />
              <span className="absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/25" />
            </div>
          </div>
          <p className="mb-2 font-heading text-[11px] font-semibold uppercase tracking-[0.32em] text-muted-foreground">
            Jesus Crash V2
          </p>
          <h1 className="font-heading text-3xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>}
        </div>

        <div className="rounded-3xl border border-border/80 bg-card/80 p-6 text-card-foreground shadow-[0_30px_80px_-40px_hsl(var(--grape)/0.7)] backdrop-blur-xl sm:p-8">
          {children}
        </div>

        {footer && <p className="mt-6 text-center text-sm text-muted-foreground">{footer}</p>}
      </div>
    </div>
  );
}