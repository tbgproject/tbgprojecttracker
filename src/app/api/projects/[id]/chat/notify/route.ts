import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { projectRef, writeNotification } from "@/lib/server/projects";
import type { ProjectDoc } from "@/lib/types";

/**
 * Chat messages are written by the client (rules-checked). This sends the side effects that
 * clients can't write: @mention and reply notifications. Only the message's author may call it,
 * and only once per message.
 */
export const POST = handle(async (req, ctx: RouteContext<"/api/projects/[id]/chat/notify">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  const { messageId } = await parseBody(req, z.object({ messageId: z.string().min(1) }));
  const db = adminDb();
  const msgRef = db.doc(`projects/${id}/messages/${messageId}`);

  const sent = await db.runTransaction(async (tx) => {
    const [pSnap, mSnap] = await Promise.all([tx.get(projectRef(id)), tx.get(msgRef)]);
    if (!pSnap.exists || !mSnap.exists) throw Errors.notFound("Message");
    const project = pSnap.data() as ProjectDoc;
    const m = mSnap.data() as {
      authorId: string;
      text: string;
      mentions?: string[];
      replyTo?: { authorId?: string } | null;
      notified?: boolean;
    };
    if (m.authorId !== caller.uid) throw Errors.forbidden("send notifications for this message");
    if (m.notified) return 0;

    const excerpt = m.text.length > 140 ? `${m.text.slice(0, 137)}…` : m.text;
    const targets = new Map<string, string>();
    for (const uid of m.mentions ?? [])
      if (project.memberIds.includes(uid)) targets.set(uid, "chat.mention");
    const replyTo = m.replyTo?.authorId;
    if (replyTo && project.memberIds.includes(replyTo) && !targets.has(replyTo))
      targets.set(replyTo, "chat.reply");
    targets.delete(caller.uid);

    for (const [uid, type] of targets) {
      writeNotification(tx, {
        uid,
        type,
        title:
          type === "chat.mention"
            ? `${caller.user.fullName} mentioned you`
            : `${caller.user.fullName} replied to you`,
        body: `${project.name}: ${excerpt}`,
        link: `/projects/${id}/chat?m=${messageId}`,
      });
    }
    tx.update(msgRef, { notified: true });
    return targets.size;
  });
  return { sent };
});
