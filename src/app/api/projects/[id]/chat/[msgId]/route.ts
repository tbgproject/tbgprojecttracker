import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, requireSuper } from "@/lib/api/server";
import { recordDeletion } from "@/lib/server/deletions";

/** Super Admin removes any chat message (soft delete, recorded in the Audit Log). */
export const DELETE = handle(async (req, ctx: RouteContext<"/api/projects/[id]/chat/[msgId]">) => {
  const { id, msgId } = await ctx.params;
  const caller = await getCaller(req);
  requireSuper(caller, "delete other people's messages");
  const db = adminDb();
  const ref = db.doc(`projects/${id}/messages/${msgId}`);
  const [m, p] = await Promise.all([ref.get(), db.doc(`projects/${id}`).get()]);
  if (!m.exists) throw Errors.notFound("Message");
  const data = m.data() as { authorId: string; text: string; deleted?: boolean };
  if (data.deleted) return { ok: true };
  const batch = db.batch();
  batch.update(ref, {
    deleted: true,
    text: "",
    mentions: [],
    links: [],
    editedAt: Timestamp.now(),
    deletedBy: caller.uid,
  });
  recordDeletion(batch, {
    actorId: caller.uid,
    entityType: "message",
    entityId: msgId,
    label: "a chat message",
    projectId: id,
    projectName: (p.get("name") as string) ?? null,
    details: { author: data.authorId, text: data.text },
  });
  await batch.commit();
  return { ok: true };
});
