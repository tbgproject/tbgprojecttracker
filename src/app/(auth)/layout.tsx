import { BarChart3, CheckCircle2, GanttChart, ShieldCheck } from "lucide-react";

const FEATURES = [
  {
    icon: GanttChart,
    title: "Every phase, on one timeline",
    text: "Baseline vs plan vs actual, with slip days.",
  },
  {
    icon: BarChart3,
    title: "Live progress & health",
    text: "On track, at risk or delayed — at a glance.",
  },
  {
    icon: CheckCircle2,
    title: "Tasks, issues and chat",
    text: "Who is doing what, and what got resolved.",
  },
  {
    icon: ShieldCheck,
    title: "Module-level access",
    text: "Each person sees exactly what they should.",
  },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <aside className="brand-gradient relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="dot-pattern absolute inset-0 opacity-60" aria-hidden />
        <div
          className="absolute -top-24 -right-24 size-96 rounded-full bg-white/10 blur-3xl"
          aria-hidden
        />
        <div
          className="absolute -bottom-32 -left-16 size-96 rounded-full bg-fuchsia-400/20 blur-3xl"
          aria-hidden
        />
        <div className="relative flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-xl bg-white/15 text-sm font-bold ring-1 ring-white/30 backdrop-blur">
            TBG
          </div>
          <div className="leading-tight">
            <p className="text-lg font-bold">TBG</p>
            <p className="text-sm text-white/70">Project Tracker</p>
          </div>
        </div>
        <div className="relative max-w-md space-y-8">
          <div>
            <h2 className="text-4xl leading-tight font-bold tracking-tight">
              Every project, from first vendor call to go-live.
            </h2>
            <p className="mt-3 text-white/75">
              One place for the lifecycle, the team, the issues and the reports.
            </p>
          </div>
          <ul className="space-y-4">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/20">
                  <f.icon className="size-4" />
                </span>
                <div>
                  <p className="font-semibold">{f.title}</p>
                  <p className="text-sm text-white/70">{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/60">TBG · Internal use only</p>
      </aside>
      <main className="flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="mb-8 flex items-center gap-3 lg:hidden">
          <div className="brand-gradient flex size-10 items-center justify-center rounded-xl text-sm font-bold text-white">
            TBG
          </div>
          <div className="leading-tight">
            <p className="font-bold">TBG</p>
            <p className="text-muted-foreground text-sm">Project Tracker</p>
          </div>
        </div>
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
