"use client";

import { useEffect, useRef } from "react";
import { Printer, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Screen-only toolbar for print pages; opens the print dialog once the content is ready. */
export function PrintToolbar({ ready }: { ready: boolean }) {
  const printed = useRef(false);
  useEffect(() => {
    if (!ready || printed.current) return;
    printed.current = true;
    const t = setTimeout(() => window.print(), 700); // let charts finish layout
    return () => clearTimeout(t);
  }, [ready]);
  return (
    <div className="no-print bg-card/90 sticky top-0 z-10 -mx-4 mb-6 flex items-center justify-between gap-2 border-b px-6 py-2.5 text-sm backdrop-blur">
      <span className="text-muted-foreground">
        Use “Save as PDF” in the print dialog to create a PDF.
      </span>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => window.print()} disabled={!ready}>
          <Printer /> Print / Save as PDF
        </Button>
        <Button size="sm" variant="ghost" onClick={() => window.close()}>
          <X /> Close
        </Button>
      </div>
    </div>
  );
}
