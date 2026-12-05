import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { logActivity } from "@/lib/activity";
import { getCaller, handle, parseBody, requirePerm } from "@/lib/api/server";
import { createUserSchema } from "@/lib/schemas/users";
import { assertWithinCaller, effectiveFor, getRole } from "@/lib/server/users";
import { AVATAR_COLORS } from "@/lib/types";

/** Create a user (Auth account + users/{uid}). Never done with the client SDK. */
export const POST = handle(async (req) => {
  const caller = await getCaller(req);
  requirePerm(caller, "users", "create", "create users");
  const body = await parseBody(req, createUserSchema);

  const role = await getRole(body.roleId);
  const overrides = body.permissionOverrides ?? {};
  const effective = effectiveFor(role, overrides);
  assertWithinCaller(caller, effective);

  const record = await adminAuth().createUser({
    email: body.email,
    password: body.password,
    displayName: body.fullName,
  });

  try {
    const db = adminDb();
    const batch = db.batch();
    batch.set(db.doc(`users/${record.uid}`), {
      fullName: body.fullName,
      email: body.email,
      phone: body.phone,
      designation: body.designation,
      department: body.department,
      photoURL: body.photoURL,
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      roleId: role.id,
      isSuperAdmin: false,
      permissionOverrides: overrides,
      effectivePermissions: effective,
      status: "active",
      mustChangePassword: true,
      tempPasswordSetAt: FieldValue.serverTimestamp(),
      lastLoginAt: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: caller.uid,
    });
    logActivity(batch, {
      actorId: caller.uid,
      type: "user.created",
      entityType: "user",
      entityId: record.uid,
      summary: `created user ${body.fullName} (${role.name})`,
      meta: { email: body.email, roleId: role.id },
    });
    await batch.commit();
  } catch (e) {
    await adminAuth()
      .deleteUser(record.uid)
      .catch(() => {});
    throw e;
  }

  return { uid: record.uid, email: body.email };
});
