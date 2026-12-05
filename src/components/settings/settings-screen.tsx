"use client";

import { useCan } from "@/components/auth/auth-provider";
import { ChangePasswordCard } from "@/components/auth/change-password-card";
import { PageHeader } from "@/components/layout/page-header";
import { Settings as SettingsIcon } from "lucide-react";
import { CompanySettingsCard } from "./company-settings-card";
import { ProfileCard } from "./profile-card";

export function SettingsScreen() {
  const { isSuperAdmin } = useCan();
  return (
    <>
      <PageHeader
        icon={SettingsIcon}
        tone="slate"
        title="Settings"
        description={
          isSuperAdmin
            ? "Your profile, password and company settings."
            : "Your profile and password."
        }
      />
      <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
        <ProfileCard />
        <ChangePasswordCard />
        {isSuperAdmin && <CompanySettingsCard />}
      </div>
    </>
  );
}
