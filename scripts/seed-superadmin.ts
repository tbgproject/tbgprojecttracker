/**
 * Bootstrap: creates the system roles and the first Super Admin. Idempotent — safe to re-run.
 * Usage: npm run seed:superadmin   (reads .env.local)
 */
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { PRESETS, SYSTEM_ROLES, computeEffective } from "../src/lib/permissions";
import { dateKey } from "../src/lib/dates";
import { linkTemplatePhases, seedMasters } from "./lib/project-codes";
import { SEED_TEMPLATES } from "./templates-data";

function need(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) {
    console.error(`✗ Missing ${name} in .env.local`);
    process.exit(1);
  }
  return v;
}

async function main() {
  const projectId = need("FIREBASE_PROJECT_ID");
  const clientEmail = need("FIREBASE_CLIENT_EMAIL");
  const privateKey = need("FIREBASE_PRIVATE_KEY").replace(/\\n/g, "\n");
  const email = need("SUPERADMIN_EMAIL").toLowerCase();
  const fullName = need("SUPERADMIN_NAME");

  const app = initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  const auth = getAuth(app);
  const db = getFirestore(app);

  // 1. System roles (only created if missing — never overwrites edits).
  for (const r of SYSTEM_ROLES) {
    const ref = db.doc(`roles/${r.id}`);
    if ((await ref.get()).exists) {
      console.log(`• role ${r.name} exists`);
      continue;
    }
    await ref.set({
      name: r.name,
      description: r.description,
      permissions: PRESETS[r.preset].map(),
      isSystem: true,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: "seed",
    });
    console.log(`✓ role ${r.name} created`);
  }

  // 1b. Lifecycle templates (only created if missing).
  for (const t of SEED_TEMPLATES) {
    const ref = db.doc(`lifecycleTemplates/${t.id}`);
    if ((await ref.get()).exists) {
      console.log(`• template ${t.name} exists`);
      continue;
    }
    const { id: _id, ...data } = t;
    void _id;
    await ref.set({
      ...data,
      isActive: true,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: "seed",
    });
    console.log(`✓ template ${t.name} created`);
  }

  // 1c. Project code masters, and template phases linked to the Phase master.
  const log = (m: string) => console.log(m);
  await seedMasters(db, { dryRun: false, log });
  await linkTemplatePhases(db, { dryRun: false, log });

  // 2. Auth user.
  let uid: string;
  try {
    const existing = await auth.getUserByEmail(email);
    uid = existing.uid;
    if (existing.disabled) await auth.updateUser(uid, { disabled: false });
    console.log(`• auth user ${email} exists (password unchanged)`);
  } catch (e) {
    if ((e as { code?: string }).code !== "auth/user-not-found") throw e;
    // Password is only needed when the auth user doesn't exist yet.
    const password = need("SUPERADMIN_PASSWORD");
    if (password.length < 8) {
      console.error("✗ SUPERADMIN_PASSWORD must be at least 8 characters");
      process.exit(1);
    }
    uid = (await auth.createUser({ email, password, displayName: fullName })).uid;
    console.log(`✓ auth user ${email} created`);
  }

  // 3. users/{uid} doc — always ensure Super Admin flags.
  const userRef = db.doc(`users/${uid}`);
  const snap = await userRef.get();
  const adminRole = (await db.doc("roles/admin").get()).data();
  const base = {
    isSuperAdmin: true,
    status: "active",
    roleId: "admin",
    permissionOverrides: {},
    effectivePermissions: computeEffective(adminRole?.permissions, {}),
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (snap.exists) {
    await userRef.update(base);
    console.log("• users doc exists — Super Admin flags ensured");
  } else {
    await userRef.set({
      ...base,
      fullName,
      email,
      phone: "",
      designation: "Super Admin",
      department: "",
      avatarColor: "#6366f1",
      mustChangePassword: false,
      lastLoginAt: null,
      createdAt: FieldValue.serverTimestamp(),
      createdBy: "seed",
    });
    await db.collection("activity").add({
      actorId: uid,
      type: "user.created",
      entityType: "user",
      entityId: uid,
      summary: `Super Admin ${fullName} bootstrapped`,
      projectId: null,
      projectName: null,
      meta: { source: "seed" },
      createdAt: FieldValue.serverTimestamp(),
      dateKey: dateKey(),
    });
    console.log("✓ users doc created");
  }

  console.log(`\nDone. Sign in at /login as ${email}`);
}

main().catch((e) => {
  console.error("✗ Seed failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
