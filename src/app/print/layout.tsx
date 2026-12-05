import { Suspense } from "react";
import { AppGuard, FullScreenLoader } from "@/components/auth/app-guard";
import { UserDirectoryProvider } from "@/lib/hooks/use-user-directory";

/** Print-optimised pages: same auth guard as the app, no app chrome, A4-friendly width. */
export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <AppGuard>
        <UserDirectoryProvider>
          <div className="mx-auto max-w-[210mm] bg-white p-6 text-black print:p-0 [&_.bg-card]:bg-white">
            {children}
          </div>
        </UserDirectoryProvider>
      </AppGuard>
    </Suspense>
  );
}
