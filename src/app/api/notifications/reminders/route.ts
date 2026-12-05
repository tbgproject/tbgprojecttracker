import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { getCaller, handle } from "@/lib/api/server";
import { dateKey } from "@/lib/dates";
import { addDaysStr } from "@/lib/progress";
import type { TaskDoc } from "@/lib/types";

/**
 * "Due soon / overdue" reminders, computed when the user opens the app (no cron).
 * Runs at most once per user per day. Notification ids are deterministic, so nothing is duplicated.
 */
export const POST = handle(async (req) => {
  const caller = await getCaller(req);
  const today = dateKey();
  const db = adminDb();
  const userRef = db.doc(`users/${caller.uid}`);
  if ((caller.user as unknown as { remindersDate?: string }).remindersDate === today)
    return { created: 0 };

  const projects = await db
    .collection("projects")
    .where("memberIds", "array-contains", caller.uid)
    .get();
  const tomorrow = addDaysStr(today, 1);
  const pending: { ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }[] = [];
  for (const p of projects.docs) {
    const status = p.get("status");
    if (status === "archived" || status === "cancelled" || status === "completed") continue;
    const tasks = await p.ref
      .collection("tasks")
      .where("assigneeIds", "array-contains", caller.uid)
      .get();
    for (const d of tasks.docs) {
      const t = d.data() as TaskDoc;
      if (t.status === "done" || !t.dueDate || t.dueDate > tomorrow) continue;
      const kind = t.dueDate < today ? "overdue" : "due_soon";
      const ref = userRef.collection("notifications").doc(`${kind}-${d.id}-${t.dueDate}`);
      const when =
        t.dueDate < today
          ? `was due ${t.dueDate}`
          : t.dueDate === today
            ? "is due today"
            : "is due tomorrow";
      pending.push({
        ref,
        data: {
          type: `task.${kind}`,
          title: kind === "overdue" ? `Overdue: ${t.title}` : `Due soon: ${t.title}`,
          body: `${p.get("name")}: this task ${when}.`,
          link: `/projects/${p.id}/tasks?task=${d.id}`,
          read: false,
          createdAt: FieldValue.serverTimestamp(),
        },
      });
    }
  }
  // Skip reminders that already exist (e.g. an overdue notice from an earlier day).
  const existing = pending.length ? await db.getAll(...pending.map((p) => p.ref)) : [];
  const batch = db.batch();
  let created = 0;
  pending.forEach((p, i) => {
    if (existing[i]?.exists) return;
    batch.set(p.ref, p.data);
    created++;
  });
  batch.update(userRef, { remindersDate: today });
  await batch.commit();
  return { created };
});
