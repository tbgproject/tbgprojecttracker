import { Check, SkipForward } from "lucide-react";
import type { PhaseDoc } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Horizontal lifecycle stepper: ticked = done, highlighted = current (with %), grey = upcoming. */
export function PhaseStepper({
  phases,
  currentKey,
}: {
  phases: PhaseDoc[];
  currentKey: string | null;
}) {
  return (
    <ol className="flex w-full overflow-x-auto pb-1" aria-label="Lifecycle">
      {phases.map((p, i) => {
        const current = p.key === currentKey && p.status !== "completed";
        const done = p.status === "completed";
        const skipped = p.status === "skipped";
        return (
          <li
            key={p.id}
            className="flex min-w-28 flex-1 flex-col items-center text-center"
            aria-current={current ? "step" : undefined}
          >
            <div className="flex w-full items-center">
              <div
                className={cn(
                  "h-0.5 flex-1",
                  i === 0 ? "invisible" : done || current ? "bg-primary" : "bg-border",
                )}
              />
              <div
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold",
                  done && "border-primary bg-primary text-primary-foreground",
                  current && "border-primary bg-primary/10 text-primary ring-primary/20 ring-4",
                  skipped && "border-muted-foreground/40 text-muted-foreground border-dashed",
                  !done && !current && !skipped && "border-border text-muted-foreground",
                )}
              >
                {done ? (
                  <Check className="size-4" />
                ) : skipped ? (
                  <SkipForward className="size-3.5" />
                ) : (
                  i + 1
                )}
              </div>
              <div
                className={cn(
                  "h-0.5 flex-1",
                  i === phases.length - 1 ? "invisible" : done ? "bg-primary" : "bg-border",
                )}
              />
            </div>
            <p
              className={cn(
                "mt-2 line-clamp-2 px-1 text-xs",
                current
                  ? "text-foreground font-semibold"
                  : done
                    ? "text-foreground"
                    : "text-muted-foreground",
                skipped && "line-through",
              )}
            >
              {p.name}
            </p>
            {current && (
              <p className="text-primary text-xs font-medium tabular-nums">{p.progress ?? 0}%</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
