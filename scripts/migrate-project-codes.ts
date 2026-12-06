/**
 * Project codes migration. Idempotent — safe to re-run.
 *   1. seeds Project types / Companies / Phases (by code; never overwrites edits)
 *   2. links lifecycle-template phases to the Phase master (by name; unmatched → next free code)
 *   3. links project phases the same way and gives every project without a code its code
 *      (Project Date = createdAt, Type 01, Company 01, serials in createdAt order)
 *   4. recomputes usageCount on every master entry
 * Usage: npm run migrate:project-codes            (add -- --dry-run to only print what would change)
 */
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import {
  linkTemplatePhases,
  migrateProjects,
  recountUsage,
  seedMasters,
} from "./lib/project-codes";

function need(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) {
    console.error(`✗ Missing ${name} in .env.local`);
    process.exit(1);
  }
  return v;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const app = initializeApp({
    credential: cert({
      projectId: need("FIREBASE_PROJECT_ID"),
      clientEmail: need("FIREBASE_CLIENT_EMAIL"),
      privateKey: need("FIREBASE_PRIVATE_KEY").replace(/\\n/g, "\n"),
    }),
  });
  const db = getFirestore(app);
  const opts = { dryRun, log: (m: string) => console.log(m) };
  if (dryRun) console.log("DRY RUN — nothing is written.\n");

  console.log("1/4 Code masters");
  await seedMasters(db, opts);
  console.log("2/4 Lifecycle templates");
  await linkTemplatePhases(db, opts);
  console.log("3/4 Projects");
  await migrateProjects(db, opts);
  console.log("4/4 Usage counts");
  await recountUsage(db, opts);
  console.log("\nDone.");
}

main().catch((e) => {
  console.error("✗ Migration failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
