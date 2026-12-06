/**
 * Firestore Security Rules tests (spec §9) — employee vs admin vs super admin.
 * Run: npm run test:rules   (starts the Firestore emulator; needs Java 11+)
 */
import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  addDoc,
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { PRESETS } from "../../src/lib/permissions";

let env: RulesTestEnvironment;

const users = {
  super: { isSuperAdmin: true, roleId: "admin", effectivePermissions: PRESETS.full.map() },
  admin: { isSuperAdmin: false, roleId: "staff", effectivePermissions: PRESETS.manager.map() }, // scope "all"
  emp: { isSuperAdmin: false, roleId: "employee", effectivePermissions: PRESETS.contributor.map() }, // scope "assigned"
  other: {
    isSuperAdmin: false,
    roleId: "employee",
    effectivePermissions: PRESETS.contributor.map(),
  },
  viewer: {
    isSuperAdmin: false,
    roleId: "employee",
    effectivePermissions: PRESETS.contributor.map(),
  },
  gone: {
    isSuperAdmin: false,
    roleId: "employee",
    effectivePermissions: PRESETS.contributor.map(),
    status: "disabled",
  },
};

const as = (uid: keyof typeof users | null) =>
  uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-tbg-rules",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});
afterAll(async () => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [uid, u] of Object.entries(users)) {
      await setDoc(doc(db, "users", uid), {
        fullName: uid,
        email: `${uid}@tbg.test`,
        avatarColor: "#6366f1",
        status: "active",
        mustChangePassword: false,
        permissionOverrides: {},
        ...u,
      });
    }
    await setDoc(doc(db, "roles", "employee"), { name: "Employee", permissions: {} });
    await setDoc(doc(db, "projects", "p1"), {
      name: "ICCB Website",
      memberIds: ["emp", "admin", "viewer"],
      memberRoles: { emp: "member", admin: "manager", viewer: "viewer" },
    });
    await setDoc(doc(db, "projects", "p2"), {
      name: "Private",
      memberIds: ["admin"],
      memberRoles: { admin: "manager" },
    });
    await setDoc(doc(db, "projects/p1/phases/ph1"), { name: "Vendor Hunting", order: 0 });
    await setDoc(doc(db, "projects/p2/phases/ph1"), { name: "Secret", order: 0 });
    await setDoc(doc(db, "projects/p1/tasks/t1"), {
      title: "Compare proposals",
      assigneeIds: ["emp"],
    });
    await setDoc(doc(db, "projects/p2/tasks/t2"), { title: "Hidden task", assigneeIds: ["admin"] });
    await setDoc(doc(db, "projects/p1/issues/i1"), { title: "Quote missing", assigneeId: "emp" });
    await setDoc(doc(db, "activity/a1"), {
      actorId: "emp",
      projectId: "p1",
      summary: "did a thing",
    });
    await setDoc(doc(db, "activity/a2"), {
      actorId: "admin",
      projectId: "p1",
      summary: "did p1 thing",
    });
    await setDoc(doc(db, "activity/a3"), {
      actorId: "admin",
      projectId: "p2",
      summary: "did p2 thing",
    });
    await setDoc(doc(db, "users/emp/notifications/n1"), { title: "Hi", read: false });
    await setDoc(doc(db, "projectTypes/t1"), { code: "01", name: "Website", isActive: true });
    await setDoc(doc(db, "companies/c1"), { code: "01", name: "TBG", isActive: true });
    await setDoc(doc(db, "phaseMasters/m1"), { code: "01", name: "Vendor Hunting" });
    await setDoc(doc(db, "counters/projectSerial"), { value: 7 });
  });
});

describe("project code masters", () => {
  it("active users read masters and the serial counter", async () => {
    await assertSucceeds(getDoc(doc(as("emp"), "projectTypes/t1")));
    await assertSucceeds(getDocs(collection(as("emp"), "companies")));
    await assertSucceeds(getDoc(doc(as("emp"), "phaseMasters/m1")));
    await assertSucceeds(getDoc(doc(as("emp"), "counters/projectSerial")));
  });
  it("disabled and signed-out users can't", async () => {
    await assertFails(getDoc(doc(as("gone"), "projectTypes/t1")));
    await assertFails(getDoc(doc(as(null), "counters/projectSerial")));
  });
  it("nobody writes masters or counters directly — not even the super admin", async () => {
    await assertFails(setDoc(doc(as("super"), "projectTypes/t2"), { code: "02", name: "X" }));
    await assertFails(updateDoc(doc(as("super"), "companies/c1"), { code: "02" }));
    await assertFails(setDoc(doc(as("super"), "counters/projectSerial"), { value: 1 }));
  });
});

describe("users", () => {
  it("signed-out users can't read anything", async () => {
    await assertFails(getDoc(doc(as(null), "users/emp")));
  });
  it("active users read basic profiles; disabled users can't", async () => {
    await assertSucceeds(getDoc(doc(as("emp"), "users/admin")));
    await assertFails(getDoc(doc(as("gone"), "users/admin")));
  });
  it("own profile: only name and picture link", async () => {
    await assertSucceeds(
      updateDoc(doc(as("emp"), "users/emp"), {
        fullName: "Emp Loyee",
        photoURL: "https://example.com/me.jpg",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(updateDoc(doc(as("emp"), "users/emp"), { isSuperAdmin: true }));
    await assertFails(
      updateDoc(doc(as("emp"), "users/emp"), {
        avatarColor: "#000000",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(as("emp"), "users/emp"), {
        fullName: "Emp Loyee",
        photoURL: "javascript:alert(1)",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(as("emp"), "users/emp"), {
        photoURL: "javascript:alert(1)",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(as("emp"), "users/emp"), { effectivePermissions: PRESETS.full.map() }),
    );
    await assertFails(
      updateDoc(doc(as("emp"), "users/admin"), {
        fullName: "Hacked",
        photoURL: "",
        updatedAt: serverTimestamp(),
      }),
    );
  });
});

describe("projects (scope)", () => {
  it("employee (assigned) sees only member projects", async () => {
    await assertSucceeds(getDoc(doc(as("emp"), "projects/p1")));
    await assertFails(getDoc(doc(as("emp"), "projects/p2")));
    await assertSucceeds(
      getDocs(
        query(collection(as("emp"), "projects"), where("memberIds", "array-contains", "emp")),
      ),
    );
    await assertFails(getDocs(collection(as("emp"), "projects")));
  });
  it("admin (scope all) and super admin see every project", async () => {
    await assertSucceeds(getDocs(collection(as("admin"), "projects")));
    await assertSucceeds(getDoc(doc(as("super"), "projects/p2")));
  });
  it("phases follow lifecycle access", async () => {
    await assertSucceeds(getDoc(doc(as("emp"), "projects/p1/phases/ph1")));
    await assertFails(getDoc(doc(as("emp"), "projects/p2/phases/ph1")));
  });
  it("no client can write project data", async () => {
    await assertFails(setDoc(doc(as("super"), "projects/p3"), { name: "x", memberIds: ["super"] }));
    await assertFails(updateDoc(doc(as("admin"), "projects/p1"), { progress: 100 }));
    await assertFails(
      setDoc(doc(as("emp"), "projects/p1/tasks/t9"), { title: "x", assigneeIds: ["emp"] }),
    );
    await assertFails(setDoc(doc(as("super"), "activity/x"), { actorId: "super" }));
  });
});

describe("tasks & My Work", () => {
  it("members read project tasks; non-members don't", async () => {
    await assertSucceeds(getDoc(doc(as("emp"), "projects/p1/tasks/t1")));
    await assertFails(getDoc(doc(as("emp"), "projects/p2/tasks/t2")));
  });
  it("My Work collection-group query works only for your own tasks", async () => {
    await assertSucceeds(
      getDocs(
        query(collectionGroup(as("emp"), "tasks"), where("assigneeIds", "array-contains", "emp")),
      ),
    );
    await assertFails(
      getDocs(
        query(collectionGroup(as("emp"), "tasks"), where("assigneeIds", "array-contains", "admin")),
      ),
    );
    await assertSucceeds(
      getDocs(query(collectionGroup(as("emp"), "issues"), where("assigneeId", "==", "emp"))),
    );
  });
});

describe("chat", () => {
  const msg = (author: string, text = "hello @admin") => ({
    authorId: author,
    text,
    mentions: [],
    replyTo: null,
    links: [],
    deleted: false,
    editedAt: null,
    createdAt: serverTimestamp(),
  });
  it("members post as themselves", async () => {
    await assertSucceeds(addDoc(collection(as("emp"), "projects/p1/messages"), msg("emp")));
  });
  it("blocks impersonation, non-members, viewers and oversized messages", async () => {
    await assertFails(addDoc(collection(as("emp"), "projects/p1/messages"), msg("admin")));
    await assertFails(addDoc(collection(as("other"), "projects/p1/messages"), msg("other")));
    await assertFails(addDoc(collection(as("viewer"), "projects/p1/messages"), msg("viewer")));
    await assertFails(
      addDoc(collection(as("emp"), "projects/p1/messages"), msg("emp", "x".repeat(4001))),
    );
  });
  it("only the author edits, within 10 minutes, and must stamp editedAt", async () => {
    const ref = await addDoc(collection(as("emp"), "projects/p1/messages"), msg("emp"));
    await assertSucceeds(
      updateDoc(doc(as("emp"), ref.path), { text: "edited", editedAt: serverTimestamp() }),
    );
    await assertFails(updateDoc(doc(as("emp"), ref.path), { text: "no stamp" }));
    await assertFails(
      updateDoc(doc(as("admin"), ref.path), { text: "hijack", editedAt: serverTimestamp() }),
    );
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "projects/p1/messages/old"), {
        ...msg("emp"),
        createdAt: new Date(Date.now() - 11 * 60 * 1000),
      });
    });
    await assertFails(
      updateDoc(doc(as("emp"), "projects/p1/messages/old"), {
        text: "too late",
        editedAt: serverTimestamp(),
      }),
    );
  });
  it("own read-marker only", async () => {
    await assertSucceeds(
      setDoc(doc(as("emp"), "projects/p1/chatReads/emp"), { lastReadAt: serverTimestamp() }),
    );
    await assertFails(
      setDoc(doc(as("emp"), "projects/p1/chatReads/admin"), { lastReadAt: serverTimestamp() }),
    );
  });
});

describe("notifications", () => {
  it("own only; only the read flag may change", async () => {
    await assertSucceeds(getDoc(doc(as("emp"), "users/emp/notifications/n1")));
    await assertFails(getDoc(doc(as("admin"), "users/emp/notifications/n1")));
    await assertSucceeds(updateDoc(doc(as("emp"), "users/emp/notifications/n1"), { read: true }));
    await assertFails(
      updateDoc(doc(as("emp"), "users/emp/notifications/n1"), { title: "changed" }),
    );
    await assertFails(
      setDoc(doc(as("emp"), "users/admin/notifications/x"), { title: "spam", read: false }),
    );
  });
});

describe("activity (audit log)", () => {
  it("employee reads own entries and entries of projects they belong to", async () => {
    await assertSucceeds(
      getDocs(query(collection(as("emp"), "activity"), where("actorId", "==", "emp"))),
    );
    await assertSucceeds(
      getDocs(query(collection(as("emp"), "activity"), where("projectId", "==", "p1"))),
    );
    await assertFails(
      getDocs(query(collection(as("emp"), "activity"), where("projectId", "==", "p2"))),
    );
    await assertFails(getDocs(collection(as("emp"), "activity")));
  });
  it("admin (activity: all) and super admin read everything", async () => {
    await assertSucceeds(getDocs(collection(as("admin"), "activity")));
    await assertSucceeds(getDocs(collection(as("super"), "activity")));
  });
});
