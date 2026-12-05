"use client";

import { useState } from "react";
import { ExternalLink, Link2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LinkRef } from "@/lib/types";

function hostLabel(url: string): string {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    if (h.includes("drive.google") || h.includes("docs.google")) return "Google Drive";
    if (h.includes("sharepoint") || h.includes("onedrive") || h.includes("1drv")) return "OneDrive";
    if (h.includes("dropbox")) return "Dropbox";
    if (h.includes("figma")) return "Figma";
    return h;
  } catch {
    return url;
  }
}

/** Tidy link chips (v1 attachments are links — no file uploads). */
export function LinkChips({ links }: { links: LinkRef[] }) {
  if (!links?.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {links.map((l, i) => (
        <a
          key={`${l.url}-${i}`}
          href={l.url}
          target="_blank"
          rel="noreferrer noopener"
          className="bg-muted/60 hover:bg-muted inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-xs"
          title={l.url}
        >
          <Link2 className="text-muted-foreground size-3 shrink-0" />
          <span className="truncate">{l.label || hostLabel(l.url)}</span>
          <ExternalLink className="text-muted-foreground size-3 shrink-0" />
        </a>
      ))}
    </div>
  );
}

export function LinksEditor({
  value,
  onChange,
  max = 10,
}: {
  value: LinkRef[];
  onChange: (v: LinkRef[]) => void;
  max?: number;
}) {
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const add = () => {
    let u = url.trim();
    if (!u) return;
    if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
    try {
      new URL(u);
    } catch {
      setErr("Enter a valid link");
      return;
    }
    onChange([...value, { url: u, label: label.trim() }]);
    setUrl("");
    setLabel("");
    setErr(null);
  };

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="space-y-1">
          {value.map((l, i) => (
            <li key={i} className="flex items-center gap-2 text-sm">
              <Link2 className="text-muted-foreground size-3.5 shrink-0" />
              <span className="min-w-0 flex-1 truncate" title={l.url}>
                {l.label || l.url}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Remove link"
                onClick={() => onChange(value.filter((_, j) => j !== i))}
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {value.length < max && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            placeholder="Paste a link (Drive, OneDrive, Figma…)"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            aria-label="Link URL"
            aria-invalid={!!err}
            className="flex-1"
          />
          <Input
            placeholder="Label (optional)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            aria-label="Link label"
            className="sm:w-40"
          />
          <Button type="button" variant="outline" onClick={add} disabled={!url.trim()}>
            <Plus /> Add
          </Button>
        </div>
      )}
      {err && <p className="text-destructive text-xs">{err}</p>}
    </div>
  );
}
