/**
 * Backdated demo activity for the last 45 days so reports and charts have history to show.
 * Every entry is tagged meta.demo = true.
 *
 *   npm run seed:history            # add (skips if already added)
 *   npm run seed:history -- --remove  # delete every demo history entry
 */
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { Timestamp, getFirestore } from "firebase-admin/firestore";

const env = process.env;
const app = initializeApp({
  credential: cert({
    projectId: env.FIREBASE_PROJECT_ID,
    clientEmail: env.FIREBASE_CLIENT_EMAIL,
    privateKey: env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  }),
});
const db = getFirestore(app);
const auth = getAuth(app);

// deterministic pseudo-random so re-runs look the same
let seed = 42;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];

const WORK: Record<string, string[]> = {
  "Corporate Website Revamp": [
    "Homepage hero section",
    "About us page layout",
    "CMS news module",
    "Contact form validation",
    "Bangla typography pass",
    "Image optimisation",
    "Footer and sitemap",
    "Leadership page",
    "SEO meta tags",
    "Mobile navigation",
  ],
  "Annual Partner Summit 2027": [
    "Speaker shortlist",
    "Venue floor plan",
    "Registration form",
    "Sponsor deck",
    "Badge design",
    "Catering menu tasting",
    "AV rider",
    "Invitation wave 2",
  ],
  "Office Network Upgrade": [
    "Level 3 switch install",
    "Cable labelling",
    "Wi-Fi survey level 4",
    "Firewall rules",
    "VLAN plan",
    "Access point mounting",
  ],
};
const ISSUES = [
  "Broken link on careers page",
  "Slow load on mobile",
  "Vendor invoice mismatch",
  "Missing SSL on staging",
  "Projector not compatible",
  "Duplicate registrations",
  "Switch firmware outdated",
  "Typos in Bangla copy",
];

async function main() {
  const existing = await db.collection("activity").where("meta.demo", "==", true).get();
  if (process.argv.includes("--remove")) {
    for (let i = 0; i < existing.docs.length; i += 400) {
      const b = db.batch();
      existing.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
      await b.commit();
    }
    console.log(`✓ removed ${existing.size} demo history entries`);
    return;
  }
  if (!existing.empty) {
    console.log(
      `• demo history already present (${existing.size} entries). Use --remove first to regenerate.`,
    );
    return;
  }

  const emails = [
    "rahim.demo@tbg.test",
    "nusrat.demo@tbg.test",
    "tanvir.demo@tbg.test",
    "farhana.demo@tbg.test",
    "karim.demo@tbg.test",
  ];
  const people: { uid: string; email: string; weight: number }[] = [];
  for (const [i, e] of emails.entries()) {
    try {
      people.push({
        uid: (await auth.getUserByEmail(e)).uid,
        email: e,
        weight: [0.6, 1.3, 1, 0.9, 0.8][i],
      });
    } catch {
      console.log(`• ${e} not found — run npm run seed:demo first`);
    }
  }
  const projects = (await db.collection("projects").get()).docs
    .filter((d) => WORK[d.get("name") as string])
    .map((d) => ({
      id: d.id,
      name: d.get("name") as string,
      members: d.get("memberIds") as string[],
    }));
  if (!people.length || !projects.length) return;

  const now = new Date();
  const rows: Record<string, unknown>[] = [];
  for (let day = 45; day >= 1; day--) {
    const date = new Date(now.getTime() - day * 86_400_000);
    const dow = new Date(date.toLocaleString("en-US", { timeZone: "Asia/Dhaka" })).getDay();
    if (dow === 5) continue; // Friday off
    const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(date);
    for (const p of people) {
      const mine = projects.filter((pr) => pr.members.includes(p.uid));
      if (!mine.length) continue;
      const n = Math.round(rnd() * 3 * p.weight);
      for (let k = 0; k < n; k++) {
        const pr = pick(mine);
        const item = pick(WORK[pr.name]);
        const r = rnd();
        const at = new Date(date);
        at.setUTCHours(3 + Math.floor(rnd() * 9), Math.floor(rnd() * 60));
        const base = {
          actorId: p.uid,
          projectId: pr.id,
          projectName: pr.name,
          createdAt: Timestamp.fromDate(at),
          dateKey,
        };
        if (r < 0.45) {
          const h = Math.round((0.5 + rnd() * 5) * 4) / 4;
          rows.push({
            ...base,
            type: "update.posted",
            entityType: "update",
            entityId: `demo-${rows.length}`,
            summary: `posted an update on '${item}': progress and next steps`,
            meta: { demo: true, hoursSpent: h },
          });
        } else if (r < 0.72) {
          rows.push({
            ...base,
            type: "task.completed",
            entityType: "task",
            entityId: `demo-${rows.length}`,
            summary: `completed task '${item}'`,
            meta: { demo: true, onTime: rnd() > 0.2 },
          });
        } else if (r < 0.84) {
          rows.push({
            ...base,
            type: "issue.logged",
            entityType: "issue",
            entityId: `demo-${rows.length}`,
            summary: `logged bug '${pick(ISSUES)}'`,
            meta: { demo: true },
          });
        } else if (r < 0.96) {
          rows.push({
            ...base,
            type: "issue.resolved",
            entityType: "issue",
            entityId: `demo-${rows.length}`,
            summary: `resolved issue '${pick(ISSUES)}'`,
            meta: { demo: true },
          });
        } else {
          rows.push({
            ...base,
            type: "task.created",
            entityType: "task",
            entityId: `demo-${rows.length}`,
            summary: `created task '${item}'`,
            meta: { demo: true },
          });
        }
      }
    }
  }
  for (let i = 0; i < rows.length; i += 400) {
    const b = db.batch();
    rows.slice(i, i + 400).forEach((r) => b.set(db.collection("activity").doc(), r));
    await b.commit();
  }
  console.log(`✓ added ${rows.length} backdated demo activity entries (last 45 days)`);
}

main().catch((e) => {
  console.error("✗", e instanceof Error ? e.message : e);
  process.exit(1);
});
