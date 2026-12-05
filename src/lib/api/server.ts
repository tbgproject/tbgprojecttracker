import "server-only";
import { unstable_rethrow } from "next/navigation";
import { connection, NextResponse } from "next/server";
import type { z } from "zod";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { can, type ActionOf, type ModuleKey } from "@/lib/permissions";
import type { UserDoc } from "@/lib/types";
import { ApiError, Errors, type ApiErrorBody } from "./errors";

export type Caller = { uid: string; user: UserDoc };

/** Verifies `Authorization: Bearer <idToken>` and loads the caller's active user doc. */
export async function getCaller(req: Request): Promise<Caller> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw Errors.unauthenticated();

  let uid: string;
  try {
    uid = (await adminAuth().verifyIdToken(token, true)).uid;
  } catch {
    throw Errors.unauthenticated();
  }

  const snap = await adminDb().doc(`users/${uid}`).get();
  if (!snap.exists) throw Errors.forbidden("use this app");
  const user = { id: uid, ...snap.data() } as UserDoc;
  if (user.status !== "active") throw new ApiError(403, "disabled", "Your account is disabled.");
  return { uid, user };
}

export function requirePerm<M extends ModuleKey>(
  caller: Caller,
  module: M,
  action: ActionOf<M>,
  what?: string,
) {
  if (!can(caller.user, module, action)) throw Errors.forbidden(what);
}

export function requireSuper(caller: Caller, what?: string) {
  if (!caller.user.isSuperAdmin) throw Errors.forbidden(what);
}

/** Parses JSON body with a zod schema, mapping issues to field errors. */
export async function parseBody<S extends z.ZodType>(
  req: Request,
  schema: S,
): Promise<z.output<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw Errors.invalid("Request body must be JSON.");
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    const fields: Record<string, string> = {};
    for (const i of r.error.issues) fields[i.path.join(".") || "_"] ??= i.message;
    throw Errors.invalid(r.error.issues[0]?.message ?? "Invalid input.", fields);
  }
  return r.data;
}

/** Wraps a handler: typed JSON on success, consistent error shape on failure. */
export function handle<Ctx>(fn: (req: Request, ctx: Ctx) => Promise<unknown>) {
  return async (req: Request, ctx: Ctx) => {
    try {
      // Route handlers always run per request (never prerendered at build time).
      await connection();
      const data = await fn(req, ctx);
      return NextResponse.json(data ?? { ok: true });
    } catch (e) {
      // Let Next.js internal control-flow errors (e.g. dynamic bail-outs) through untouched.
      unstable_rethrow(e);
      if (e instanceof ApiError) {
        return NextResponse.json<ApiErrorBody>(
          { error: { code: e.code, message: e.message, fields: e.fields } },
          { status: e.status },
        );
      }
      const fbCode = (e as { code?: string })?.code ?? "";
      if (fbCode === "auth/email-already-exists") {
        return NextResponse.json<ApiErrorBody>(
          { error: { code: "conflict", message: "A user with this email already exists." } },
          { status: 409 },
        );
      }
      console.error("[api]", e);
      return NextResponse.json<ApiErrorBody>(
        { error: { code: "internal", message: "Something went wrong. Please try again." } },
        { status: 500 },
      );
    }
  };
}
