"use client";

import { useState } from "react";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useMe } from "@/components/auth/auth-provider";
import { UserAvatar } from "@/components/users/user-avatar";
import { db } from "@/lib/firebase/client";
import { profileSchema } from "@/lib/schemas/users";

/** Own profile: the only user fields a client may write directly (rules enforce this). */
export function ProfileCard() {
  const me = useMe();
  const [fullName, setFullName] = useState(me.fullName);
  const [photoURL, setPhotoURL] = useState(me.photoURL ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = fullName !== me.fullName || photoURL.trim() !== (me.photoURL ?? "");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const parsed = profileSchema.safeParse({ fullName, photoURL });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await updateDoc(doc(db, "users", me.id), { ...parsed.data, updatedAt: serverTimestamp() });
      toast.success("Profile updated.");
    } catch {
      toast.error("Couldn't save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile</CardTitle>
        <CardDescription>How you appear to your colleagues.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save}>
          <FieldGroup>
            <div className="flex items-center gap-4">
              <UserAvatar
                name={fullName}
                color={me.avatarColor}
                src={photoURL.trim() || null}
                size="xl"
              />
              <div className="text-sm">
                <p className="font-medium">{me.email}</p>
                <p className="text-muted-foreground">
                  {[me.designation, me.department].filter(Boolean).join(" · ") || "—"}
                </p>
              </div>
            </div>
            <Field>
              <FieldLabel htmlFor="p-name">Display name</FieldLabel>
              <Input id="p-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </Field>
            <Field data-invalid={!!error}>
              <FieldLabel htmlFor="p-photo">Profile picture link</FieldLabel>
              <Input
                id="p-photo"
                placeholder="https://…/photo.jpg"
                value={photoURL}
                onChange={(e) => setPhotoURL(e.target.value)}
                aria-invalid={!!error}
              />
              <FieldDescription>
                Paste a public https image link (e.g. from your LinkedIn or Google profile). Leave
                empty to show your initials.
              </FieldDescription>
              <FieldError errors={[error ? { message: error } : undefined]} />
            </Field>
            <div>
              <Button type="submit" disabled={!dirty || saving}>
                {saving && <Loader2 className="animate-spin" />}
                Save profile
              </Button>
            </div>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
