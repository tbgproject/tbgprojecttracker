"use client";

import { ShieldOff } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import type { ActionOf, ModuleKey } from "@/lib/permissions";
import { useCan } from "./auth-provider";

/** Page-level gate: blocks direct URL access to screens the user lacks permission for. */
export function RequirePermission<M extends ModuleKey>({
  module,
  action,
  superAdminOnly,
  children,
}: {
  module?: M;
  action?: ActionOf<M>;
  superAdminOnly?: boolean;
  children: React.ReactNode;
}) {
  const { can, isSuperAdmin } = useCan();
  const allowed = superAdminOnly ? isSuperAdmin : module && action ? can(module, action) : true;
  if (!allowed) {
    return (
      <EmptyState
        icon={ShieldOff}
        title="You don't have access to this page"
        description="Ask your administrator if you need access."
      />
    );
  }
  return <>{children}</>;
}
