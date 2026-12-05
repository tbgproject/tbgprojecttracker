"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/components/auth/auth-provider";
import { api, errorMessage } from "@/lib/api/client";
import { auth } from "@/lib/firebase/client";

const schema = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});
type Values = z.infer<typeof schema>;

function authErrorMessage(code: string): string {
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/invalid-email":
      return "Incorrect email or password.";
    case "auth/user-disabled":
      return "This account has been disabled. Contact your administrator.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a few minutes and try again.";
    case "auth/network-request-failed":
      return "Network error. Check your connection.";
    default:
      return "Couldn't sign in. Please try again.";
  }
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { status, profile } = useAuth();
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [resetEmail, setResetEmail] = useState("");
  const [sending, setSending] = useState(false);

  const next = params.get("next");
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  // Already signed in → go straight in.
  useEffect(() => {
    if (status === "ready" && profile.status === "active") {
      router.replace(profile.mustChangePassword ? "/change-password" : target);
    }
  }, [status, profile, router, target]);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(v: Values) {
    try {
      await signInWithEmailAndPassword(auth, v.email.trim(), v.password);
    } catch (e) {
      form.setError("root", { message: authErrorMessage((e as { code?: string }).code ?? "") });
      return;
    }
    try {
      await api("/api/auth/session", { method: "POST", body: {} });
    } catch (e) {
      await auth.signOut();
      form.setError("root", { message: errorMessage(e) });
    }
  }

  async function sendReset(e: React.FormEvent) {
    e.preventDefault();
    if (!z.email().safeParse(resetEmail.trim()).success) {
      toast.error("Enter a valid email address.");
      return;
    }
    setSending(true);
    try {
      await sendPasswordResetEmail(auth, resetEmail.trim());
    } catch {
      /* don't reveal whether the account exists */
    } finally {
      setSending(false);
    }
    toast.success("If that email has an account, a reset link is on its way.");
    setMode("login");
  }

  if (mode === "forgot") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Reset your password</CardTitle>
          <CardDescription>We&apos;ll email you a link to set a new password.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={sendReset}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="reset-email">Email</FieldLabel>
                <Input
                  id="reset-email"
                  type="email"
                  autoComplete="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  autoFocus
                />
              </Field>
              <Button type="submit" disabled={sending}>
                {sending && <Loader2 className="animate-spin" />}
                Send reset link
              </Button>
              <Button type="button" variant="ghost" onClick={() => setMode("login")}>
                Back to sign in
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    );
  }

  const { errors, isSubmitting } = form.formState;
  return (
    <Card className="rounded-3xl p-2 shadow-[0_24px_60px_-30px_oklch(0.5_0.12_40/0.35)]">
      <CardHeader>
        <CardTitle className="text-2xl font-bold tracking-tight">Welcome back</CardTitle>
        <CardDescription>Sign in with the credentials your administrator gave you.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.email}>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                autoFocus
                aria-invalid={!!errors.email}
                {...form.register("email")}
              />
              <FieldError errors={[errors.email]} />
            </Field>
            <Field data-invalid={!!errors.password}>
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground text-xs underline-offset-4 hover:underline"
                  onClick={() => {
                    setResetEmail(form.getValues("email"));
                    setMode("forgot");
                  }}
                >
                  Forgot password?
                </button>
              </div>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                aria-invalid={!!errors.password}
                {...form.register("password")}
              />
              <FieldError errors={[errors.password]} />
            </Field>
            {errors.root && (
              <p role="alert" className="text-destructive text-sm">
                {errors.root.message}
              </p>
            )}
            <Button
              type="submit"
              size="lg"
              className="rounded-xl"
              disabled={isSubmitting || status === "loading"}
            >
              {isSubmitting && <Loader2 className="animate-spin" />}
              Sign in
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
