"use client";

import { useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type Credentials = {
  name: string;
  email: string;
  password: string;
  kind: "created" | "reset";
};

/** Shown once after create/reset. The password is never stored or shown again. */
export function CredentialsDialog({
  creds,
  onClose,
}: {
  creds: Credentials | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const loginUrl = typeof window !== "undefined" ? `${window.location.origin}/login` : "/login";
  const text = creds
    ? `TBG Project Tracker\nLogin: ${loginUrl}\nEmail: ${creds.email}\nTemporary password: ${creds.password}\nYou'll be asked to set your own password on first sign-in.`
    : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Credentials copied.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Select the text and copy it manually.");
    }
  }

  return (
    <Dialog open={!!creds} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-4" />
            {creds?.kind === "reset" ? "Password reset" : "User created"}
          </DialogTitle>
          <DialogDescription>
            Share these with {creds?.name}. This password won&apos;t be shown again.
          </DialogDescription>
        </DialogHeader>
        {creds && (
          <dl className="bg-muted/50 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl border p-4 text-sm">
            <dt className="text-muted-foreground">Login URL</dt>
            <dd className="truncate font-mono">{loginUrl}</dd>
            <dt className="text-muted-foreground">Email</dt>
            <dd className="truncate font-mono">{creds.email}</dd>
            <dt className="text-muted-foreground">Password</dt>
            <dd className="font-mono select-all">{creds.password}</dd>
          </dl>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={copy}>
            {copied ? <Check /> : <Copy />} Copy credentials
          </Button>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
