"use client";

import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { LinksEditor } from "@/components/common/links";
import { api, errorMessage } from "@/lib/api/client";
import { workUpdateSchema } from "@/lib/schemas/tasks";
import type { LinkRef, TaskDoc, TaskStatus } from "@/lib/types";
import { TASK_STATUS_META, TASK_STATUS_ORDER } from "./task-meta";

const KEEP = "__keep";

/** Work update: what I did, hours, optional status change and links. */
export function PostUpdateForm({
  task,
  onPosted,
  autoFocus,
}: {
  task: TaskDoc;
  onPosted?: () => void;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState("");
  const [hours, setHours] = useState("");
  const [status, setStatus] = useState<string>(KEEP);
  const [links, setLinks] = useState<LinkRef[]>([]);
  const [showLinks, setShowLinks] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = workUpdateSchema.safeParse({
      text,
      hoursSpent: hours === "" ? null : Number(hours),
      status: status === KEEP ? null : status,
      links,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message);
      return;
    }
    setSaving(true);
    try {
      await api(`/api/projects/${task.projectId}/tasks/${task.id}/updates`, { body: parsed.data });
      toast.success("Update posted.");
      setText("");
      setHours("");
      setStatus(KEEP);
      setLinks([]);
      setShowLinks(false);
      onPosted?.();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border p-3">
      <Textarea
        aria-label="What did you do?"
        placeholder="What did you work on? Any blockers?"
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus={autoFocus}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submit(e);
        }}
      />
      <div className="flex flex-wrap items-end gap-3">
        <Field className="w-28">
          <FieldLabel htmlFor={`hrs-${task.id}`} className="text-xs">
            Hours spent
          </FieldLabel>
          <Input
            id={`hrs-${task.id}`}
            type="number"
            min={0}
            max={24}
            step={0.25}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            className="h-8"
          />
        </Field>
        <Field className="w-40">
          <FieldLabel htmlFor={`st-${task.id}`} className="text-xs">
            Status
          </FieldLabel>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger id={`st-${task.id}`} size="sm" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={KEEP}>Keep ({TASK_STATUS_META[task.status].label})</SelectItem>
              {TASK_STATUS_ORDER.filter((s) => s !== task.status).map((s: TaskStatus) => (
                <SelectItem key={s} value={s}>
                  {TASK_STATUS_META[s].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Button type="button" variant="ghost" size="sm" onClick={() => setShowLinks((s) => !s)}>
          {showLinks ? "Hide links" : links.length ? `Links (${links.length})` : "Add links"}
        </Button>
        <Button
          type="submit"
          size="sm"
          className="ml-auto"
          disabled={saving || text.trim().length < 2}
        >
          {saving ? <Loader2 className="animate-spin" /> : <Send />} Post update
        </Button>
      </div>
      {showLinks && <LinksEditor value={links} onChange={setLinks} />}
    </form>
  );
}
