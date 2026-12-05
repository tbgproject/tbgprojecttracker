import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/require-permission";
import { OnePagerScreen } from "@/components/reports/one-pager-screen";

async function Inner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OnePagerScreen id={id} />;
}

export default function OnePagerPage({ params }: PageProps<"/reports/management/[id]">) {
  return (
    <RequirePermission module="reportsManagement" action="view">
      <Suspense>
        <Inner params={params} />
      </Suspense>
    </RequirePermission>
  );
}
