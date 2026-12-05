"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api, errorMessage } from "@/lib/api/client";
import { auth } from "@/lib/firebase/client";
import { changePasswordSchema } from "@/lib/schemas/users";
import { useAuth } from "./auth-provider";

type Values = z.infer<typeof changePasswordSchema>;

/**
 * Change own password. `standalone` = the forced first-login screen (outside the app shell).
 */
export function ChangePasswordCard({ standalone = false }: { standalone?: boolean }) {
  const router = useRouter();
  const authState = useAuth();
  const form = useForm<Values>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  useEffect(() => {
    if (standalone && authState.status === "signedOut") router.replace("/login");
  }, [standalone, authState.status, router]);

  async function onSubmit(v: Values) {
    const user = auth.currentUser;
    if (!user?.email) return;
    try {
      await reauthenticateWithCredential(
        user,
        EmailAuthProvider.credential(user.email, v.currentPassword),
      );
    } catch {
      form.setError("currentPassword", { message: "Current password is incorrect." });
      return;
    }
    try {
      await updatePassword(user, v.newPassword);
      await user.getIdToken(true);
      await api("/api/auth/password-changed", { method: "POST", body: {} });
      toast.success("Password changed.");
      form.reset();
      if (standalone) router.replace("/dashboard");
    } catch (e) {
      const code = (e as { code?: string }).code;
      form.setError("root", {
        message: code === "auth/weak-password" ? "That password is too weak." : errorMessage(e),
      });
    }
  }

  const { errors, isSubmitting } = form.formState;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{standalone ? "Set a new password" : "Change password"}</CardTitle>
        <CardDescription>
          {standalone
            ? "For security, choose your own password before continuing."
            : "You'll stay signed in on this device."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.currentPassword}>
              <FieldLabel htmlFor="currentPassword">
                {standalone ? "Temporary password" : "Current password"}
              </FieldLabel>
              <Input
                id="currentPassword"
                type="password"
                autoComplete="current-password"
                aria-invalid={!!errors.currentPassword}
                {...form.register("currentPassword")}
              />
              <FieldError errors={[errors.currentPassword]} />
            </Field>
            <Field data-invalid={!!errors.newPassword}>
              <FieldLabel htmlFor="newPassword">New password</FieldLabel>
              <Input
                id="newPassword"
                type="password"
                autoComplete="new-password"
                aria-invalid={!!errors.newPassword}
                {...form.register("newPassword")}
              />
              <FieldDescription>At least 8 characters.</FieldDescription>
              <FieldError errors={[errors.newPassword]} />
            </Field>
            <Field data-invalid={!!errors.confirmPassword}>
              <FieldLabel htmlFor="confirmPassword">Confirm new password</FieldLabel>
              <Input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                aria-invalid={!!errors.confirmPassword}
                {...form.register("confirmPassword")}
              />
              <FieldError errors={[errors.confirmPassword]} />
            </Field>
            {errors.root && (
              <p role="alert" className="text-destructive text-sm">
                {errors.root.message}
              </p>
            )}
            <Button type="submit" disabled={isSubmitting || authState.status !== "ready"}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {standalone ? "Save and continue" : "Change password"}
            </Button>
            {standalone && (
              <Button type="button" variant="ghost" onClick={() => void authState.signOut()}>
                Sign out
              </Button>
            )}
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
