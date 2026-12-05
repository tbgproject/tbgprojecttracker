import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import {
  PERMISSION_MODULES,
  computeEffective,
  normalize,
  type PermissionMap,
} from "@/lib/permissions";
import type { RoleDoc, UserDoc } from "@/lib/types";
import { Errors } from "@/lib/api/errors";
import type { Caller } from "@/lib/api/server";

export async function getRole(roleId: string): Promise<RoleDoc> {
  const snap = await adminDb().doc(`roles/${roleId}`).get();
  if (!snap.exists)
    throw Errors.invalid("That role no longer exists.", { roleId: "Choose a role" });
  return { id: snap.id, ...snap.data() } as RoleDoc;
}

export async function getUser(uid: string): Promise<UserDoc> {
  const snap = await adminDb().doc(`users/${uid}`).get();
  if (!snap.exists) throw Errors.notFound("User");
  return { id: snap.id, ...snap.data() } as UserDoc;
}

/**
 * Privilege-escalation guard: a non-super-admin may only grant permissions they hold themselves,
 * and never a wider scope than their own.
 */
export function assertWithinCaller(caller: Caller, granted: PermissionMap) {
  if (caller.user.isSuperAdmin) return;
  const mine = normalize(caller.user.effectivePermissions);
  const next = normalize(granted);
  const rank = { self: 0, assigned: 1, all: 2 } as const;
  for (const m of PERMISSION_MODULES) {
    for (const a of m.actions) {
      if (next[m.key][a.key] === true && mine[m.key][a.key] !== true) {
        throw Errors.forbidden(`grant "${m.label} → ${a.label}" (you don't have it yourself)`);
      }
    }
    if ("scopes" in m) {
      const s1 = next[m.key].scope as keyof typeof rank;
      const s0 = mine[m.key].scope as keyof typeof rank;
      if (rank[s1] > rank[s0])
        throw Errors.forbidden(`grant a wider scope on "${m.label}" than your own`);
    }
  }
}

export function effectiveFor(role: RoleDoc, overrides: PermissionMap | undefined) {
  return computeEffective(role.permissions, overrides);
}
