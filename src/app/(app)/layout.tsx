import { Suspense } from "react";
import { AppGuard, FullScreenLoader } from "@/components/auth/app-guard";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { TopBar } from "@/components/layout/top-bar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { UserDirectoryProvider } from "@/lib/hooks/use-user-directory";
import { NotificationsProvider } from "@/components/notifications/notifications-provider";

/**
 * Everything under (app) is client-rendered behind the auth guard, which reads the URL
 * (usePathname) — so the whole shell sits inside one Suspense boundary.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <AppGuard>
        <UserDirectoryProvider>
          <NotificationsProvider>
            <SidebarProvider>
              <AppSidebar />
              <SidebarInset className="bg-card md:ring-border min-w-0 md:ring-1">
                <TopBar />
                <div className="mx-auto w-full max-w-[1400px] min-w-0 flex-1 p-4 md:px-8 md:py-6">
                  {children}
                </div>
              </SidebarInset>
            </SidebarProvider>
          </NotificationsProvider>
        </UserDirectoryProvider>
      </AppGuard>
    </Suspense>
  );
}
