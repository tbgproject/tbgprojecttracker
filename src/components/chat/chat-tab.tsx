"use client";

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  Loader2,
  MessagesSquare,
  MoreHorizontal,
  Pencil,
  Reply,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useCan, useMe } from "@/components/auth/auth-provider";
import { LinkChips } from "@/components/common/links";
import { QueryError } from "@/components/activity/activity-feed";
import { EmptyState } from "@/components/layout/empty-state";
import { useProject } from "@/components/projects/project-context";
import { UserAvatar } from "@/components/users/user-avatar";
import { api, errorMessage } from "@/lib/api/client";
import { dateKey, fmtDate, fmtDateTime, toDate } from "@/lib/dates";
import { db } from "@/lib/firebase/client";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import type { LinkRef, UserDoc } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useMessages, type MessageDoc } from "./use-messages";

const PAGE = 50;
const EDIT_WINDOW_MS = 10 * 60 * 1000;
const URL_RE = /\bhttps?:\/\/[^\s<>()]+[^\s<>().,!?;:'"]/gi;

function extractLinks(text: string): LinkRef[] {
  return Array.from(new Set(text.match(URL_RE) ?? []))
    .slice(0, 10)
    .map((url) => ({ url, label: "" }));
}

function mentionedIn(text: string, members: UserDoc[]) {
  return members.filter((u) => text.includes(`@${u.fullName}`)).map((u) => u.id);
}

/** Renders text with highlighted @mentions and clickable links. */
function RichText({ text, members }: { text: string; members: UserDoc[] }) {
  const names = members.map((u) => u.fullName).sort((a, b) => b.length - a.length);
  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${[URL_RE.source, ...escaped.map((n) => `@${n}`)].join("|")})`, "gi");
  const parts = text.split(re).filter((p) => p !== undefined && p !== "");
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//i.test(p) ? (
          <a
            key={i}
            href={p}
            target="_blank"
            rel="noreferrer noopener"
            className="text-primary break-all underline-offset-2 hover:underline"
          >
            {p}
          </a>
        ) : p.startsWith("@") && names.some((n) => `@${n}`.toLowerCase() === p.toLowerCase()) ? (
          <span key={i} className="bg-primary/10 text-primary rounded px-0.5 font-medium">
            {p}
          </span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

export function ChatTab() {
  const me = useMe();
  const dir = useDirectory();
  const params = useSearchParams();
  const { project, canDo, isMember } = useProject();
  const [max, setMax] = useState(PAGE);
  const msgs = useMessages(canDo("chat", "view") ? project.id : null, max);
  const members = useMemo(
    () => project.memberIds.map((u) => dir.byId.get(u)).filter((u): u is UserDoc => !!u),
    [project.memberIds, dir.byId],
  );
  const canPost = canDo("chat", "post") && isMember && project.memberRoles[me.id] !== "viewer";

  const [lastReadAt, setLastReadAt] = useState<number | null | undefined>(
    isMember ? undefined : null,
  );
  const [replyTo, setReplyTo] = useState<MessageDoc | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const highlight = params.get("m");

  // Unread divider: remember where the user had read up to when they opened the chat.
  useEffect(() => {
    if (!isMember) return;
    getDoc(doc(db, "projects", project.id, "chatReads", me.id))
      .then((s) => setLastReadAt(toDate(s.data()?.lastReadAt)?.getTime() ?? 0))
      .catch(() => setLastReadAt(null));
  }, [project.id, me.id, isMember]);

  // Mark as read whenever new messages arrive while the chat is open.
  const newest = msgs.data.at(-1)?.id;
  useEffect(() => {
    if (!isMember || !newest) return;
    const t = setTimeout(() => {
      setDoc(doc(db, "projects", project.id, "chatReads", me.id), {
        lastReadAt: serverTimestamp(),
      }).catch(() => {});
    }, 800);
    return () => clearTimeout(t);
  }, [newest, project.id, me.id, isMember]);

  // Keep the view pinned to the bottom when new messages arrive (unless the user scrolled up).
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (highlight) {
      const target = el.querySelector(`[data-mid="${highlight}"]`);
      if (target) {
        target.scrollIntoView({ block: "center" });
        return;
      }
    }
    if (nearBottom.current) el.scrollTop = el.scrollHeight;
  }, [msgs.data.length, newest, highlight]);

  if (!canDo("chat", "view"))
    return <EmptyState icon={MessagesSquare} title="You don't have access to chat" />;

  const firstUnread =
    lastReadAt === undefined || lastReadAt === null
      ? null
      : msgs.data.find(
          (m) => m.authorId !== me.id && (toDate(m.createdAt)?.getTime() ?? 0) > lastReadAt,
        )?.id;

  return (
    <div className="bg-card flex h-[calc(100svh-22rem)] min-h-[420px] flex-col overflow-hidden rounded-xl border">
      <div
        ref={scroller}
        className="flex-1 overflow-y-auto px-4 py-3"
        onScroll={(e) => {
          const el = e.currentTarget;
          nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
        }}
      >
        {msgs.error ? (
          <QueryError error={msgs.error} what="Chat" />
        ) : msgs.loading ? (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex gap-3">
                <Skeleton className="size-8 rounded-full" />
                <Skeleton className="h-12 flex-1" />
              </div>
            ))}
          </div>
        ) : msgs.data.length === 0 ? (
          <EmptyState
            icon={MessagesSquare}
            title="No messages yet"
            description={
              canPost ? "Start the conversation. Use @ to mention a teammate." : undefined
            }
          />
        ) : (
          <>
            {msgs.data.length >= max && (
              <div className="mb-3 flex justify-center">
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    nearBottom.current = false;
                    setMax((m) => m + PAGE);
                  }}
                >
                  Load earlier messages
                </Button>
              </div>
            )}
            <ol className="space-y-1">
              {msgs.data.map((m, i) => {
                const prev = msgs.data[i - 1];
                const day = dateKey(toDate(m.createdAt) ?? new Date());
                const prevDay = prev ? dateKey(toDate(prev.createdAt) ?? new Date()) : null;
                const grouped =
                  prev &&
                  prev.authorId === m.authorId &&
                  prevDay === day &&
                  (toDate(m.createdAt)?.getTime() ?? 0) - (toDate(prev.createdAt)?.getTime() ?? 0) <
                    5 * 60 * 1000 &&
                  !m.replyTo;
                return (
                  <Fragment key={m.id}>
                    {day !== prevDay && (
                      <li
                        className="text-muted-foreground my-4 flex items-center gap-3 text-xs"
                        aria-label={fmtDate(day)}
                      >
                        <span className="bg-border h-px flex-1" />
                        {day === dateKey() ? "Today" : fmtDate(day)}
                        <span className="bg-border h-px flex-1" />
                      </li>
                    )}
                    {m.id === firstUnread && (
                      <li className="my-3 flex items-center gap-3 text-xs font-medium text-red-600 dark:text-red-400">
                        <span className="h-px flex-1 bg-red-400/60" /> New messages{" "}
                        <span className="h-px flex-1 bg-red-400/60" />
                      </li>
                    )}
                    <MessageRow
                      m={m}
                      grouped={!!grouped}
                      members={members}
                      highlighted={m.id === highlight}
                      editing={editing === m.id}
                      canReply={canPost}
                      onReply={() => setReplyTo(m)}
                      onEdit={() => setEditing(m.id)}
                      onDoneEditing={() => setEditing(null)}
                    />
                  </Fragment>
                );
              })}
            </ol>
          </>
        )}
      </div>
      {canPost ? (
        <Composer
          members={members}
          replyTo={replyTo}
          onClearReply={() => setReplyTo(null)}
          onSent={() => {
            nearBottom.current = true;
            setReplyTo(null);
          }}
        />
      ) : (
        <p className="text-muted-foreground border-t px-4 py-3 text-center text-sm">
          {isMember
            ? "You can read this chat but not post."
            : "Only project members can post in this chat."}
        </p>
      )}
    </div>
  );
}

function MessageRow({
  m,
  grouped,
  members,
  highlighted,
  editing,
  canReply,
  onReply,
  onEdit,
  onDoneEditing,
}: {
  m: MessageDoc;
  grouped: boolean;
  members: UserDoc[];
  highlighted: boolean;
  editing: boolean;
  canReply: boolean;
  onReply: () => void;
  onEdit: () => void;
  onDoneEditing: () => void;
}) {
  const me = useMe();
  const dir = useDirectory();
  const { project } = useProject();
  const author = dir.byId.get(m.authorId);
  const created = toDate(m.createdAt);
  const [now] = useState(() => Date.now());
  const mine = m.authorId === me.id;
  const editable =
    mine && !m.deleted && !m.pending && created && now - created.getTime() < EDIT_WINDOW_MS;
  const { isSuperAdmin } = useCan();
  const superDelete = isSuperAdmin && !editable && !m.deleted && !m.pending;
  const [text, setText] = useState(m.text);
  const [busy, setBusy] = useState(false);

  async function saveEdit() {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, "projects", project.id, "messages", m.id), {
        text: text.trim(),
        mentions: mentionedIn(text, members),
        links: extractLinks(text),
        editedAt: serverTimestamp(),
      });
      onDoneEditing();
    } catch {
      toast.error("Messages can only be edited within 10 minutes.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (superDelete) {
      try {
        await api(`/api/projects/${project.id}/chat/${m.id}`, { method: "DELETE" });
        toast.success("Message deleted.");
      } catch (e) {
        toast.error(errorMessage(e));
      }
      return;
    }
    try {
      await updateDoc(doc(db, "projects", project.id, "messages", m.id), {
        text: "",
        mentions: [],
        links: [],
        deleted: true,
        editedAt: serverTimestamp(),
      });
    } catch {
      toast.error("Messages can only be deleted within 10 minutes.");
    }
  }

  return (
    <li
      data-mid={m.id}
      className={cn(
        "group hover:bg-muted/40 relative flex gap-3 rounded-lg px-2",
        grouped ? "py-0.5" : "mt-2 py-1.5",
        highlighted && "bg-primary/10 ring-primary/30 ring-1",
        m.pending && "opacity-60",
      )}
    >
      <div className="w-8 shrink-0">
        {!grouped && (
          <UserAvatar name={author?.fullName} color={author?.avatarColor} src={author?.photoURL} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        {!grouped && (
          <p className="text-xs">
            <span className="font-medium">{author?.fullName ?? "Unknown user"}</span>{" "}
            <span className="text-muted-foreground" title={fmtDateTime(created)}>
              {created
                ? created.toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "Asia/Dhaka",
                  })
                : ""}
            </span>
          </p>
        )}
        {m.replyTo && (
          <p className="text-muted-foreground mt-0.5 mb-1 truncate border-l-2 pl-2 text-xs">
            <span className="font-medium">{dir.name(m.replyTo.authorId)}</span>: {m.replyTo.text}
          </p>
        )}
        {m.deleted ? (
          <p className="text-muted-foreground text-sm italic">Message deleted</p>
        ) : editing ? (
          <div className="space-y-2">
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={2}
              autoFocus
              aria-label="Edit message"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void saveEdit();
                }
                if (e.key === "Escape") onDoneEditing();
              }}
            />
            <div className="flex gap-2">
              <Button size="xs" onClick={saveEdit} disabled={busy || !text.trim()}>
                Save
              </Button>
              <Button size="xs" variant="ghost" onClick={onDoneEditing}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <>
            <p className="text-sm break-words whitespace-pre-wrap">
              <RichText text={m.text} members={members} />
              {m.editedAt && (
                <span className="text-muted-foreground ml-1 text-[11px]">(edited)</span>
              )}
            </p>
            {m.links?.length > 0 && (
              <div className="mt-1.5">
                <LinkChips links={m.links} />
              </div>
            )}
          </>
        )}
      </div>
      {!m.deleted && !editing && (canReply || editable || superDelete) && (
        <div className="absolute top-1 right-2 hidden gap-0.5 group-focus-within:flex group-hover:flex">
          {canReply && (
            <Button variant="ghost" size="icon-xs" aria-label="Reply" onClick={onReply}>
              <Reply />
            </Button>
          )}
          {(editable || superDelete) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-xs" aria-label="Message actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {editable && (
                  <DropdownMenuItem onSelect={onEdit}>
                    <Pencil /> Edit
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem variant="destructive" onSelect={remove}>
                  <Trash2 /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}
    </li>
  );
}

function Composer({
  members,
  replyTo,
  onClearReply,
  onSent,
}: {
  members: UserDoc[];
  replyTo: MessageDoc | null;
  onClearReply: () => void;
  onSent: () => void;
}) {
  const me = useMe();
  const dir = useDirectory();
  const { project } = useProject();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const ta = useRef<HTMLTextAreaElement>(null);

  const suggestions = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return members
      .filter((u) => u.id !== me.id && u.fullName.toLowerCase().includes(q))
      .slice(0, 6);
  }, [mentionQuery, members, me.id]);

  function onChange(v: string) {
    setText(v);
    const caret = ta.current?.selectionStart ?? v.length;
    const before = v.slice(0, caret);
    const m = before.match(/(?:^|\s)@([^\s@]{0,30}(?: [^\s@]{0,30})?)$/);
    setMentionQuery(m ? m[1] : null);
    setActive(0);
  }

  function pick(u: UserDoc) {
    const el = ta.current;
    const caret = el?.selectionStart ?? text.length;
    const before = text
      .slice(0, caret)
      .replace(/@([^\s@]{0,30}(?: [^\s@]{0,30})?)$/, `@${u.fullName} `);
    const next = before + text.slice(caret);
    setText(next);
    setMentionQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(before.length, before.length);
    });
  }

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    if (body.length > 4000) {
      toast.error("Messages can be up to 4000 characters.");
      return;
    }
    setSending(true);
    const mentions = mentionedIn(body, members).filter((u) => u !== me.id);
    try {
      const ref = await addDoc(collection(db, "projects", project.id, "messages"), {
        authorId: me.id,
        text: body,
        mentions,
        replyTo: replyTo
          ? { id: replyTo.id, authorId: replyTo.authorId, text: replyTo.text.slice(0, 140) }
          : null,
        links: extractLinks(body),
        deleted: false,
        editedAt: null,
        createdAt: serverTimestamp(),
      });
      setText("");
      onSent();
      if (mentions.length || (replyTo && replyTo.authorId !== me.id)) {
        api(`/api/projects/${project.id}/chat/notify`, { body: { messageId: ref.id } }).catch(
          () => {},
        );
      }
    } catch {
      toast.error("Couldn't send the message. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="relative border-t p-3">
      {replyTo && (
        <div className="bg-muted/60 mb-2 flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs">
          <Reply className="text-muted-foreground size-3.5" />
          <span className="min-w-0 flex-1 truncate">
            Replying to <span className="font-medium">{dir.name(replyTo.authorId)}</span>:{" "}
            {replyTo.text}
          </span>
          <Button variant="ghost" size="icon-xs" aria-label="Cancel reply" onClick={onClearReply}>
            <X />
          </Button>
        </div>
      )}
      {suggestions.length > 0 && (
        <ul
          className="bg-popover absolute bottom-full left-3 z-10 mb-1 w-64 overflow-hidden rounded-lg border shadow-md"
          role="listbox"
          aria-label="Mention a teammate"
        >
          {suggestions.map((u, i) => (
            <li key={u.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                className={cn(
                  "flex w-full items-center gap-2 px-3 py-2 text-left text-sm",
                  i === active && "bg-muted",
                )}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(u);
                }}
              >
                <UserAvatar name={u.fullName} color={u.avatarColor} src={u.photoURL} size="sm" />
                <span className="truncate">{u.fullName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-end gap-2">
        <Textarea
          ref={ta}
          rows={1}
          value={text}
          placeholder="Message the team… (@ to mention, Shift+Enter for a new line)"
          aria-label="Message"
          className="max-h-40 min-h-10 resize-none"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (suggestions.length) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => (a + 1) % suggestions.length);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => (a - 1 + suggestions.length) % suggestions.length);
                return;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                pick(suggestions[active]);
                return;
              }
              if (e.key === "Escape") {
                setMentionQuery(null);
                return;
              }
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <Button size="icon" aria-label="Send" onClick={send} disabled={sending || !text.trim()}>
          {sending ? <Loader2 className="animate-spin" /> : <Send />}
        </Button>
      </div>
    </div>
  );
}
