"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "./auth-provider";

function FullScreenLoader() {
  return (
    <div className="flex min-h-svh items-center justify-center">
      <Loader2 className="text-muted-foreground size-6 animate-spin" aria-label="Loading" />
    </div>
  );
}

/**
 * Guard for the (app) route group:
 * not signed in → /login · mustChangePassword → /change-password · disabled / no profile → sign out.
 */
export function AppGuard({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const blocked =
    auth.status === "noProfile" || (auth.status === "ready" && auth.profile.status !== "active");

  useEffect(() => {
    if (auth.status === "signedOut") {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    } else if (blocked) {
      toast.error(
        auth.status === "noProfile"
          ? "Your account isn't set up yet. Contact your administrator."
          : "Your account has been disabled.",
      );
      void auth.signOut();
    } else if (auth.status === "ready" && auth.profile.mustChangePassword) {
      router.replace("/change-password");
    }
  }, [auth, blocked, pathname, router]);

  if (auth.status !== "ready" || blocked || auth.profile.mustChangePassword) {
    return <FullScreenLoader />;
  }
  return <>{children}</>;
}

export { FullScreenLoader };
