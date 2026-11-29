"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { TextField } from "@/components/ui/TextField";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(254, "Email is too long."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer.")
    .refine((value) => new TextEncoder().encode(value).length <= 72, "Password is too long for secure verification."),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginForm({ justRegistered = false }: { justRegistered?: boolean }) {
  const { login } = useAuth();
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), mode: "onBlur" });

  const onSubmit = async (values: LoginValues) => {
    setFormError(null);
    try {
      await login({ email: values.email, password: values.password });
      router.replace("/");
    } catch (error) {
      if (error instanceof ApiError && error.details.length > 0) {
        for (const detail of error.details) {
          if (detail.field === "email" || detail.field === "password") {
            setError(detail.field, { message: detail.message });
          }
        }
      } else {
        setFormError(error instanceof Error ? error.message : "Sign in failed. Please try again.");
      }
    }
  };

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Sign in to Playlog"
      description="Pick up where your next great game begins."
    >
      {justRegistered ? (
        <div className="form-success" role="status">Your account is ready. Sign in to start your Playlog.</div>
      ) : null}

      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextField
          {...register("email")}
          id="login-email"
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          leadingIcon={<Mail size={17} />}
        />

        <TextField
          {...register("password")}
          id="login-password"
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder="Enter your password"
          error={errors.password?.message}
          leadingIcon={<LockKeyhole size={17} />}
          trailingAction={
            <button
              className="password-toggle"
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          }
        />

        {formError ? <div className="form-error" role="alert">{formError}</div> : null}

        <Button type="submit" className="submit-button" disabled={isSubmitting}>
          {isSubmitting ? <><Spinner label="Signing in" /> Signing in</> : <>Sign in <ArrowRight size={17} /></>}
        </Button>
      </form>

      <p className="auth-switch">
        New to Playlog? <Link href="/register">Create an account</Link>
      </p>
    </AuthShell>
  );
}
