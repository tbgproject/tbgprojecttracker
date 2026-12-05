import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { getCaller, handle } from "@/lib/api/server";

const OPEN_ISSUE = new Set(["open", "in_progress", "reopened"]);

/** Timestamps → epoch millis so the client can treat them like dates. */
function plain(id: string, data: Record<string, unknown>) {
  const out: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(data)) out[k] = v instanceof Timestamp ? v.toMillis() : v;
  return out;
}

/**
 * My Work: tasks and issues assigned to the caller across their projects.
 * Served from the server so it needs no collection-group index.
 */
export const GET = handle(async (req) => {
  const { uid } = await getCaller(req);
  const db = adminDb();
  const projects = await db.collection("projects").where("memberIds", "array-contains", uid).get();
  const live = projects.docs.filter(
    (p) => !["archived", "cancelled"].includes(p.get("status") as string),
  );
  const [taskSnaps, issueSnaps] = await Promise.all([
    Promise.all(
      live.map((p) => p.ref.collection("tasks").where("assigneeIds", "array-contains", uid).get()),
    ),
    Promise.all(live.map((p) => p.ref.collection("issues").where("assigneeId", "==", uid).get())),
  ]);
  return {
    tasks: taskSnaps.flatMap((s) => s.docs.map((d) => plain(d.id, d.data()))),
    issues: issueSnaps
      .flatMap((s) => s.docs.map((d) => plain(d.id, d.data())))
      .filter((x) => OPEN_ISSUE.has(x.status as string) || x.status === "resolved"),
  };
});
