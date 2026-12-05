/** Decorative concentric arcs (echo of the dashboard health gauge). */
function Arcs() {
  const arcs = [
    { r: 190, color: "#ffffff", opacity: 0.9, dash: 72 },
    { r: 160, color: "#5eead4", opacity: 0.95, dash: 58 },
    { r: 130, color: "#fde68a", opacity: 0.95, dash: 86 },
    { r: 100, color: "#7c2d12", opacity: 0.35, dash: 44 },
  ];
  return (
    <svg viewBox="0 0 420 220" className="w-full max-w-md" aria-hidden>
      {arcs.map((a, i) => {
        const d = `M ${210 - a.r} 210 A ${a.r} ${a.r} 0 0 1 ${210 + a.r} 210`;
        return (
          <g key={a.r}>
            <path
              d={d}
              fill="none"
              stroke="white"
              strokeOpacity="0.15"
              strokeWidth="18"
              strokeLinecap="round"
            />
            <path
              d={d}
              fill="none"
              stroke={a.color}
              strokeOpacity={a.opacity}
              strokeWidth="18"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${a.dash} 100`}
              className="gauge-arc"
              style={{ animationDelay: `${i * 120}ms` }}
            />
          </g>
        );
      })}
    </svg>
  );
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-orange-400 via-[#ee6a4e] to-rose-500 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="dot-pattern absolute inset-0 opacity-40" aria-hidden />
        <div
          className="absolute -top-24 -right-24 size-96 rounded-full bg-amber-200/30 blur-3xl"
          aria-hidden
        />
        <div
          className="absolute -bottom-32 -left-16 size-96 rounded-full bg-teal-300/25 blur-3xl"
          aria-hidden
        />

        <div className="relative flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-white text-sm font-bold text-[#ee6a4e] shadow-lg shadow-black/10">
            TBG
          </div>
          <div className="leading-tight">
            <p className="text-lg font-bold">TBG</p>
            <p className="text-sm text-white/80">Project Tracker</p>
          </div>
        </div>

        <div className="relative flex justify-center">
          <Arcs />
        </div>

        <p className="relative text-xs text-white/75">TBG · Internal use only</p>
      </aside>

      <main className="bg-background relative flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="mb-8 flex items-center gap-3 lg:hidden">
          <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-400 to-rose-500 text-sm font-bold text-white">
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
