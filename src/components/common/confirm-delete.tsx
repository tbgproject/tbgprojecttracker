"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/api/client";

/**
 * Destructive confirmation. With `typeToConfirm`, the user must type that text first
 * (used for big deletes like whole projects). Every delete is recorded in the Audit Log.
 */
export function ConfirmDelete({
  open,
  onOpenChange,
  title,
  description,
  typeToConfirm,
  confirmLabel = "Delete",
  onConfirm,
  successMessage,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: React.ReactNode;
  typeToConfirm?: string;
  confirmLabel?: string;
  onConfirm: () => Promise<unknown>;
  successMessage?: string;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <Body
          title={title}
          description={description}
          typeToConfirm={typeToConfirm}
          confirmLabel={confirmLabel}
          onConfirm={onConfirm}
          successMessage={successMessage}
          onClose={() => onOpenChange(false)}
        />
      )}
    </AlertDialog>
  );
}

function Body({
  title,
  description,
  typeToConfirm,
  confirmLabel,
  onConfirm,
  successMessage,
  onClose,
}: {
  title: string;
  description: React.ReactNode;
  typeToConfirm?: string;
  confirmLabel: string;
  onConfirm: () => Promise<unknown>;
  successMessage?: string;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const ok = !typeToConfirm || typed.trim() === typeToConfirm.trim();

  async function run() {
    setBusy(true);
    try {
      await onConfirm();
      if (successMessage) toast.success(successMessage);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400">
          <Trash2 className="size-5" />
        </div>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription asChild>
          <div className="space-y-2">
            <div>{description}</div>
            <p className="text-xs">This is recorded in the Audit Log.</p>
          </div>
        </AlertDialogDescription>
      </AlertDialogHeader>
      {typeToConfirm && (
        <div className="space-y-1.5">
          <p className="text-sm">
            Type <span className="bg-muted rounded px-1 font-mono">{typeToConfirm}</span> to
            confirm.
          </p>
          <Input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoFocus
            aria-label="Type to confirm"
          />
        </div>
      )}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
        <Button variant="destructive" onClick={run} disabled={!ok || busy}>
          {busy && <Loader2 className="animate-spin" />}
          {confirmLabel}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
