/**
 * Demo data: 5 users, 3 projects in different phases, realistic tasks / updates / issues / chat.
 *
 * It drives the real API (so activity log, roll-ups and notifications are exactly what the app
 * produces). Start the app first, then:
 *
 *   npm run dev                       # in another terminal
 *   DEMO_PASSWORD='Demo#2026x' npm run seed:demo
 *
 * Optional: SEED_BASE_URL (default http://localhost:3000). Idempotent: existing demo users are
 * reused and projects whose name already exists are skipped.
 */
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { addDaysStr, schedulePhases } from "../src/lib/progress";
import { dateKey } from "../src/lib/dates";

const env = process.env;
const BASE = env.SEED_BASE_URL ?? "http://localhost:3000";
const PASSWORD = env.DEMO_PASSWORD ?? "";
if (PASSWORD.length < 8) {
  console.error(
    "✗ Set DEMO_PASSWORD (8+ chars) — it becomes the temporary password of the demo users.",
  );
  process.exit(1);
}

const app = initializeApp({
  credential: cert({
    projectId: env.FIREBASE_PROJECT_ID,
    clientEmail: env.FIREBASE_CLIENT_EMAIL,
    privateKey: env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  }),
});
const auth = getAuth(app);
const db = getFirestore(app);

async function tokenFor(uid: string) {
  const ct = await auth.createCustomToken(uid);
  // Works against the Auth emulator too (FIREBASE_AUTH_EMULATOR_HOST).
  const host = env.FIREBASE_AUTH_EMULATOR_HOST
    ? `http://${env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com`
    : "https://identitytoolkit.googleapis.com";
  const r = await fetch(
    `${host}/v1/accounts:signInWithCustomToken?key=${env.NEXT_PUBLIC_FIREBASE_API_KEY}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: ct, returnSecureToken: true }),
    },
  );
  const j = (await r.json()) as { idToken?: string; error?: { message: string } };
  if (!j.idToken) throw new Error(`sign-in failed for ${uid}: ${j.error?.message}`);
  return j.idToken;
}

const tokens = new Map<string, string>();
async function call<T = Record<string, unknown>>(
  uid: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  if (!tokens.has(uid)) tokens.set(uid, await tokenFor(uid));
  const r = await fetch(BASE + path, {
    method,
    headers: { authorization: `Bearer ${tokens.get(uid)}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message: string } };
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${j.error?.message ?? ""}`);
  return j;
}

const PEOPLE = [
  {
    key: "pm",
    fullName: "Rahim Chowdhury",
    email: "rahim.demo@tbg.test",
    designation: "Project Manager",
    department: "PMO",
    roleId: "staff",
  },
  {
    key: "dev",
    fullName: "Nusrat Jahan",
    email: "nusrat.demo@tbg.test",
    designation: "Web Developer",
    department: "IT",
    roleId: "employee",
  },
  {
    key: "design",
    fullName: "Tanvir Ahmed",
    email: "tanvir.demo@tbg.test",
    designation: "UI Designer",
    department: "Marketing",
    roleId: "employee",
  },
  {
    key: "qa",
    fullName: "Farhana Islam",
    email: "farhana.demo@tbg.test",
    designation: "QA Analyst",
    department: "IT",
    roleId: "employee",
  },
  {
    key: "events",
    fullName: "Karim Hossain",
    email: "karim.demo@tbg.test",
    designation: "Events Coordinator",
    department: "Events",
    roleId: "employee",
  },
] as const;
type Key = (typeof PEOPLE)[number]["key"];

async function main() {
  const health = await fetch(`${BASE}/login`).catch(() => null);
  if (!health?.ok)
    throw new Error(`The app isn't reachable at ${BASE}. Start it with npm run dev.`);

  const superEmail = env.SUPERADMIN_EMAIL?.toLowerCase();
  if (!superEmail) throw new Error("SUPERADMIN_EMAIL is missing in .env.local");
  const sa = (await auth.getUserByEmail(superEmail)).uid;

  // 1. users (created through the API like an admin would; marked as onboarded for the demo)
  const uid = {} as Record<Key, string>;
  for (const p of PEOPLE) {
    try {
      uid[p.key] = (await auth.getUserByEmail(p.email)).uid;
      console.log(`• user ${p.fullName} exists`);
    } catch {
      const r = await call<{ uid: string }>(sa, "POST", "/api/users", {
        ...p,
        phone: "",
        password: PASSWORD,
      });
      uid[p.key] = r.uid;
      console.log(`✓ user ${p.fullName} (${p.email})`);
    }
    await db
      .doc(`users/${uid[p.key]}`)
      .update({ mustChangePassword: false, tempPasswordSetAt: FieldValue.delete() });
  }

  const existing = new Set(
    (await db.collection("projects").get()).docs.map((d) => d.get("name") as string),
  );
  const today = dateKey();
  const templates = Object.fromEntries(
    (await db.collection("lifecycleTemplates").get()).docs.map((d) => [
      d.id,
      d.data() as {
        phases: {
          key: string;
          phaseMasterId?: string;
          name: string;
          description: string;
          weight: number;
          defaultDays: number;
          checklist: string[];
        }[];
      },
    ]),
  );

  // Project code masters (seeded by seed:superadmin / migrate:project-codes), looked up by code.
  const masterByCode = async (col: string) =>
    Object.fromEntries(
      (await db.collection(col).get()).docs.map((d) => [d.get("code") as string, d.id]),
    );
  const typeIds = await masterByCode("projectTypes");
  const companyIds = await masterByCode("companies");
  if (!companyIds["01"])
    throw new Error(
      "Code masters missing — run npm run seed:superadmin (or migrate:project-codes)",
    );
  const TYPE_FOR: Record<string, string> = { web_vendor: "01", event: "03", simple: "04" };

  async function createProject(opts: {
    name: string;
    description: string;
    category: string;
    client: string;
    priority: "low" | "medium" | "high" | "critical";
    template: string;
    startOffset: number;
    pm: Key;
    members: { key: Key; role: "manager" | "member" | "viewer" }[];
    owners: Partial<Record<number, Key>>;
    vendor?: { name: string; contactPerson: string; phone: string; email: string };
  }) {
    const t = templates[opts.template];
    if (!t)
      throw new Error(`Template ${opts.template} missing — run npm run seed:superadmin first`);
    const start = addDaysStr(today, opts.startOffset);
    const phases = schedulePhases(
      start,
      t.phases.map((p) => ({ ...p, days: p.defaultDays })),
    ).map((p, i) => ({
      key: p.key,
      phaseMasterId: p.phaseMasterId ?? "",
      name: p.name,
      description: p.description,
      weight: p.weight,
      defaultDays: p.defaultDays,
      checklist: p.checklist,
      plannedStart: p.plannedStart,
      plannedEnd: p.plannedEnd,
      ownerId: opts.owners[i] ? uid[opts.owners[i]!] : null,
    }));
    const r = await call<{ id: string; code: string }>(uid[opts.pm], "POST", "/api/projects", {
      name: opts.name,
      description: opts.description,
      category: opts.category,
      client: opts.client,
      priority: opts.priority,
      managerId: uid[opts.pm],
      vendor: opts.vendor ?? null,
      projectTypeId: typeIds[TYPE_FOR[opts.template] ?? "01"] ?? typeIds["01"],
      companyId: companyIds["01"],
      projectDate: start,
      templateId: opts.template,
      startDate: start,
      phases,
      members: opts.members.map((m) => ({ uid: uid[m.key], role: m.role })),
    });
    console.log(`✓ project ${r.code} · ${opts.name}`);
    const ph = (await db.collection(`projects/${r.id}/phases`).orderBy("order").get()).docs.map(
      (d) => ({ id: d.id, ...(d.data() as { name: string; checklist: { id: string }[] }) }),
    );
    return { id: r.id, phases: ph };
  }

  const pm = (path: string, body?: unknown, who: Key = "pm") => call(uid[who], "POST", path, body);
  async function completePhase(
    pid: string,
    phase: { id: string; checklist: { id: string }[] },
    note: string,
  ) {
    for (const c of phase.checklist)
      await pm(`/api/projects/${pid}/phases/${phase.id}/checklist`, { itemId: c.id, done: true });
    await pm(`/api/projects/${pid}/phases/${phase.id}/complete`, { note, startNext: true });
  }
  async function task(pid: string, who: Key, body: Record<string, unknown>) {
    return (await pm(`/api/projects/${pid}/tasks`, body, who)) as { id: string };
  }

  // 2. Corporate website — vendor template, now in Development
  if (!existing.has("Corporate Website Revamp")) {
    const p = await createProject({
      name: "Corporate Website Revamp",
      description: "New bilingual corporate site with CMS, built by an external agency.",
      category: "Website",
      client: "Corporate Communications",
      priority: "high",
      template: "web_vendor",
      startOffset: -30,
      pm: "pm",
      members: [
        { key: "dev", role: "member" },
        { key: "design", role: "member" },
        { key: "qa", role: "member" },
      ],
      owners: { 3: "dev", 4: "qa" },
      vendor: {
        name: "PixelCraft Studio",
        contactPerson: "Sabbir Rahman",
        phone: "+880 1711-000000",
        email: "hello@pixelcraft.test",
      },
    });
    await completePhase(p.id, p.phases[0], "Shortlisted PixelCraft, WebNest and BrightLab.");
    await completePhase(
      p.id,
      p.phases[1],
      "PixelCraft selected — best timeline and CMS experience.",
    );
    await completePhase(
      p.id,
      p.phases[2],
      "Sitemap and requirements signed off by Corporate Comms.",
    );
    const dev = p.phases[3];
    const t1 = await task(p.id, "pm", {
      title: "Homepage UI design",
      phaseId: dev.id,
      assigneeIds: [uid.design],
      priority: "high",
      dueDate: addDaysStr(today, -2),
      estimateHours: 16,
    });
    const t2 = await task(p.id, "pm", {
      title: "Set up CMS content types",
      phaseId: dev.id,
      assigneeIds: [uid.dev],
      priority: "medium",
      dueDate: addDaysStr(today, 5),
      estimateHours: 12,
    });
    const t3 = await task(p.id, "pm", {
      title: "Bangla font and typography check",
      phaseId: dev.id,
      assigneeIds: [uid.design, uid.qa],
      priority: "medium",
      dueDate: addDaysStr(today, 1),
    });
    await task(p.id, "pm", {
      title: "Migrate news archive (2019–2026)",
      phaseId: dev.id,
      assigneeIds: [uid.dev],
      priority: "low",
      dueDate: addDaysStr(today, 14),
      estimateHours: 20,
    });
    await call(uid.design, "POST", `/api/projects/${p.id}/tasks/${t1.id}/updates`, {
      text: "Desktop and mobile homepage approved by Corporate Comms. Figma link attached.",
      hoursSpent: 6,
      status: "done",
      links: [{ url: "https://www.figma.com/file/demo-homepage", label: "Homepage – Figma" }],
    });
    await call(uid.dev, "POST", `/api/projects/${p.id}/tasks/${t2.id}/updates`, {
      text: "News, Events and Leadership content types created. Working on media library permissions.",
      hoursSpent: 4,
      status: "in_progress",
    });
    await call(uid.qa, "POST", `/api/projects/${p.id}/tasks/${t3.id}/updates`, {
      text: "Found clipping on conjunct characters in Safari. Logged an issue.",
      hoursSpent: 1.5,
      status: "blocked",
    });
    const i1 = (await call(uid.qa, "POST", `/api/projects/${p.id}/issues`, {
      title: "Bangla conjuncts clip in Safari headings",
      description:
        "Headings using the display font clip conjunct characters at 32px+ in Safari 18.",
      type: "bug",
      severity: "high",
      phaseId: dev.id,
    })) as { id: string };
    await call(uid.pm, "POST", `/api/projects/${p.id}/issues/${i1.id}/action`, {
      action: "assign",
      assigneeId: uid.design,
    });
    await call(uid.design, "POST", `/api/projects/${p.id}/issues/${i1.id}/action`, {
      action: "resolve",
      note: "Switched headings to Hind Siliguri 600 with line-height 1.35; verified in Safari 18 and iOS.",
    });
    await call(uid.qa, "POST", `/api/projects/${p.id}/issues`, {
      title: "Agency hasn't confirmed hosting SLA",
      type: "risk",
      severity: "critical",
      phaseId: dev.id,
    });
    const i3 = (await call(uid.dev, "POST", `/api/projects/${p.id}/issues`, {
      title: "Should event pages support RSVP?",
      type: "question",
      severity: "low",
    })) as { id: string };
    await call(uid.pm, "POST", `/api/projects/${p.id}/issues/${i3.id}/comments`, {
      text: "Not for launch — park it as a change request for phase 2.",
    });
  }

  // 3. Partner summit — event template, in Promotion
  if (!existing.has("Annual Partner Summit 2027")) {
    const p = await createProject({
      name: "Annual Partner Summit 2027",
      description: "One-day summit for 300 partners with keynote, panels and exhibition.",
      category: "Event",
      client: "Business Development",
      priority: "medium",
      template: "event",
      startOffset: -20,
      pm: "pm",
      members: [
        { key: "events", role: "manager" },
        { key: "design", role: "member" },
      ],
      owners: { 2: "events", 3: "events" },
    });
    await completePhase(p.id, p.phases[0], "Budget of BDT 42 lakh approved.");
    await completePhase(p.id, p.phases[1], "Hall B booked; catering and AV confirmed.");
    const promo = p.phases[2];
    const t1 = await task(p.id, "events", {
      title: "Send invitation emails (wave 1)",
      phaseId: promo.id,
      assigneeIds: [uid.events],
      priority: "high",
      dueDate: addDaysStr(today, 2),
    });
    await task(p.id, "events", {
      title: "Design event branding kit",
      phaseId: promo.id,
      assigneeIds: [uid.design],
      priority: "medium",
      dueDate: addDaysStr(today, 6),
    });
    await call(uid.events, "POST", `/api/projects/${p.id}/tasks/${t1.id}/updates`, {
      text: "Guest list cleaned (312 partners). Template ready for review.",
      hoursSpent: 3,
      status: "in_review",
    });
  }

  // 4. Network upgrade — simple template, In Progress and slipping
  if (!existing.has("Office Network Upgrade")) {
    const p = await createProject({
      name: "Office Network Upgrade",
      description: "Replace floor switches and Wi-Fi access points on levels 3–5.",
      category: "IT Infrastructure",
      client: "Admin & IT",
      priority: "medium",
      template: "simple",
      startOffset: -25,
      pm: "pm",
      members: [{ key: "dev", role: "member" }],
      owners: { 1: "dev" },
    });
    await completePhase(p.id, p.phases[0], "Equipment list approved.");
    const ip = p.phases[1];
    const t1 = await task(p.id, "pm", {
      title: "Install switches on level 3",
      phaseId: ip.id,
      assigneeIds: [uid.dev],
      priority: "high",
      dueDate: addDaysStr(today, -4),
    });
    await task(p.id, "pm", {
      title: "Install access points on level 4",
      phaseId: ip.id,
      assigneeIds: [uid.dev],
      priority: "medium",
      dueDate: addDaysStr(today, -1),
    });
    await call(uid.dev, "POST", `/api/projects/${p.id}/tasks/${t1.id}/updates`, {
      text: "Waiting on the vendor for two missing SFP modules.",
      hoursSpent: 2,
      status: "blocked",
    });
    await call(uid.pm, "POST", `/api/projects/${p.id}/timeline`, {
      reason: "Switch delivery delayed by the vendor (customs clearance).",
      changes: [
        { phaseId: ip.id, plannedStart: addDaysStr(today, -22), plannedEnd: addDaysStr(today, 10) },
      ],
    });
  }

  console.log(`\nDone. Demo users sign in with their email and DEMO_PASSWORD.`);
}

main().catch((e) => {
  console.error("✗ Demo seed failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
