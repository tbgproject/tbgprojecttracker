"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signOut as fbSignOut, type User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/client";
import { can, scopeOf, type ActionOf, type ModuleKey, type Scope } from "@/lib/permissions";
import type { UserDoc } from "@/lib/types";

type AuthState =
  | { status: "loading"; fbUser: null; profile: null }
  | { status: "signedOut"; fbUser: null; profile: null }
  /** Signed in to Firebase but no users/{uid} doc (or it can't be read). */
  | { status: "noProfile"; fbUser: User; profile: null }
  | { status: "ready"; fbUser: User; profile: UserDoc };

type AuthContextValue = AuthState & { signOut: () => Promise<void> };

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading", fbUser: null, profile: null });

  useEffect(() => {
    let unsubProfile: (() => void) | undefined;
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      unsubProfile?.();
      unsubProfile = undefined;
      if (!fbUser) {
        setState({ status: "signedOut", fbUser: null, profile: null });
        return;
      }
      setState({ status: "loading", fbUser: null, profile: null });
      // Live subscription: permission/role changes apply instantly, no re-login.
      unsubProfile = onSnapshot(
        doc(db, "users", fbUser.uid),
        (snap) => {
          if (!snap.exists()) {
            setState({ status: "noProfile", fbUser, profile: null });
            return;
          }
          setState({
            status: "ready",
            fbUser,
            profile: { id: snap.id, ...snap.data() } as UserDoc,
          });
        },
        () => setState({ status: "noProfile", fbUser, profile: null }),
      );
    });
    return () => {
      unsubProfile?.();
      unsubAuth();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, signOut: () => fbSignOut(auth) }),
    [state],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** Signed-in profile; only use under the (app) guard. */
export function useMe(): UserDoc {
  const { profile } = useAuth();
  if (!profile) throw new Error("useMe called without a signed-in profile");
  return profile;
}

export function useCan() {
  const { profile } = useAuth();
  return useMemo(
    () => ({
      can: <M extends ModuleKey>(module: M, action: ActionOf<M>) => can(profile, module, action),
      scope: (module: ModuleKey): Scope => scopeOf(profile, module),
      isSuperAdmin: !!profile?.isSuperAdmin,
    }),
    [profile],
  );
}

export function Can<M extends ModuleKey>({
  module,
  action,
  children,
  fallback = null,
}: {
  module: M;
  action: ActionOf<M>;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const { can } = useCan();
  return <>{can(module, action) ? children : fallback}</>;
}
