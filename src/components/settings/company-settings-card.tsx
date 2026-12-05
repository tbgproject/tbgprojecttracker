"use client";

import { useState } from "react";
import { Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorMessage } from "@/lib/api/client";
import { useLiveDoc } from "@/lib/hooks/use-firestore";
import { DEFAULT_SETTINGS, settingsSchema, type AppSettings } from "@/lib/schemas/settings";

export function useAppSettings(): AppSettings {
  const s = useLiveDoc<Partial<AppSettings> & { id: string }>("settings/app");
  return {
    ...DEFAULT_SETTINGS,
    ...(s.data ?? {}),
    healthThresholds: { ...DEFAULT_SETTINGS.healthThresholds, ...(s.data?.healthThresholds ?? {}) },
  };
}

export function CompanySettingsCard() {
  const s = useLiveDoc<Partial<AppSettings> & { id: string }>("settings/app");
  if (s.loading) return <Skeleton className="h-80 rounded-xl" />;
  return (
    <Form
      key={JSON.stringify(s.data ?? {})}
      initial={{ ...DEFAULT_SETTINGS, ...(s.data ?? {}) } as AppSettings}
    />
  );
}

function Form({ initial }: { initial: AppSettings }) {
  const [companyName, setCompanyName] = useState(initial.companyName);
  const [logoUrl, setLogoUrl] = useState(initial.logoUrl);
  const [atRisk, setAtRisk] = useState(String(initial.healthThresholds.atRiskGap));
  const [delayed, setDelayed] = useState(String(initial.healthThresholds.delayedGap));
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const parsed = settingsSchema.safeParse({
      companyName,
      logoUrl,
      healthThresholds: { atRiskGap: Number(atRisk), delayedGap: Number(delayed) },
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message);
      return;
    }
    setSaving(true);
    try {
      await api("/api/settings", { method: "PATCH", body: parsed.data });
      toast.success(
        "Settings saved. Health uses the new thresholds from the next update to each project.",
      );
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Company & health</CardTitle>
        <CardDescription>Only Super Admins can change these.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save}>
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="s-name">Company name</FieldLabel>
                <Input
                  id="s-name"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="s-logo">Logo link (optional)</FieldLabel>
                <Input
                  id="s-logo"
                  placeholder="https://…/logo.png"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                />
                <FieldDescription>A square PNG/SVG hosted anywhere public.</FieldDescription>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="s-risk">At risk when behind by (points)</FieldLabel>
                <Input
                  id="s-risk"
                  type="number"
                  min={1}
                  max={50}
                  value={atRisk}
                  onChange={(e) => setAtRisk(e.target.value)}
                />
                <FieldDescription>Expected progress minus actual progress.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="s-delayed">
                  Delayed when behind by more than (points)
                </FieldLabel>
                <Input
                  id="s-delayed"
                  type="number"
                  min={2}
                  max={80}
                  value={delayed}
                  onChange={(e) => setDelayed(e.target.value)}
                />
                <FieldDescription>
                  A phase past its planned end always counts as Delayed.
                </FieldDescription>
              </Field>
            </div>
            <div className="bg-muted/50 flex gap-3 rounded-xl border p-3 text-sm">
              <Info className="text-muted-foreground mt-0.5 size-4 shrink-0" />
              <p>
                <span className="font-medium">Attachments: links only.</span>{" "}
                <span className="text-muted-foreground">
                  Tasks, updates, issues and chat accept links (Google Drive, OneDrive…). Direct
                  file uploads need the Firebase Blaze plan and are switched off.
                </span>
              </p>
            </div>
            <div>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="animate-spin" />}
                Save settings
              </Button>
            </div>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
