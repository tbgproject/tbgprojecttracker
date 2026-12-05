import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { dateKey } from "@/lib/dates";
import { can, scopeOf } from "@/lib/permissions";
import { mutateProject } from "@/lib/server/projects";
import type { ProjectDoc } from "@/lib/types";

/**
 * Daily roll-up refresh without a cron: the client calls this with the projects it shows.
 * Projects not yet recomputed today get fresh expected progress, health and overdue counts.
 * No activity is written (nothing changed in the project).
 */
export const POST = handle(async (req) => {
  const caller = await getCaller(req);
  const { ids } = await parseBody(req, z.object({ ids: z.array(z.string()).max(200) }));
  const today = dateKey();
  const db = adminDb();
  const snaps = ids.length ? await db.getAll(...ids.map((i) => db.doc(`projects/${i}`))) : [];
  let refreshed = 0;
  for (const s of snaps) {
    if (!s.exists) continue;
    const p = { id: s.id, ...s.data() } as ProjectDoc;
    if (p.rollupDate === today || p.status === "archived") continue;
    const visible =
      caller.user.isSuperAdmin ||
      (can(caller.user, "projects", "view") &&
        (scopeOf(caller.user, "projects") === "all" || p.memberIds.includes(caller.uid)));
    if (!visible) continue;
    await mutateProject(p.id, caller, () => undefined, { tasks: true, issues: true });
    refreshed++;
  }
  return { refreshed };
});
