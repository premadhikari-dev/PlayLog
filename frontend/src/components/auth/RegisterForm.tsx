"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { GenrePicker } from "@/components/account/GenrePicker";
import "@/components/account/account.css";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { TextField } from "@/components/ui/TextField";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";

const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(128, "Use 128 characters or fewer.")
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Password must be at most 72 bytes.");

const registerSchema = z
  .object({
    username: z.string().trim().min(1, "Choose a username.").max(32, "Username must be 32 characters or fewer."),
    email: z.string().trim().email("Enter a valid email address.").max(254, "Email is too long."),
    password: passwordSchema,
    confirmPassword: z.string(),
    genres: z.array(z.string()).min(5, "Choose at least 5 genres."),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

type RegisterValues = z.infer<typeof registerSchema>;

export function RegisterForm() {
  const { register: createAccount } = useAuth();
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema), mode: "onBlur", defaultValues: { genres: [] } });

  const onSubmit = async (values: RegisterValues) => {
    setFormError(null);
    try {
      await createAccount({ name: values.username, email: values.email, password: values.password, genres: values.genres });
      router.replace("/login?registered=1");
    } catch (error) {
      if (error instanceof ApiError && error.details.length > 0) {
        for (const detail of error.details) {
          const field = detail.field === "name" ? "username" : detail.field;
          if (field === "username" || field === "email" || field === "password" || field === "genres") {
            setError(field, { message: detail.message });
          }
        }
      } else {
        setFormError(error instanceof Error ? error.message : "Account creation failed. Please try again.");
      }
    }
  };

  return (
    <AuthShell
      eyebrow="Start your story"
      title="Create your account"
      description="One place for every game that makes an impression."
    >
      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextField
          {...register("username")}
          id="register-username"
          label="Username"
          type="text"
          autoComplete="username"
          maxLength={32}
          placeholder="Your player name"
          error={errors.username?.message}
          leadingIcon={<UserRound size={17} />}
        />

        <TextField
          {...register("email")}
          id="register-email"
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          leadingIcon={<Mail size={17} />}
        />

        <TextField
          {...register("password")}
          id="register-password"
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="At least 8 characters"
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

        <TextField
          {...register("confirmPassword")}
          id="register-confirm-password"
          label="Confirm password"
          type={showConfirmPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Enter your password again"
          error={errors.confirmPassword?.message}
          leadingIcon={<LockKeyhole size={17} />}
          trailingAction={
            <button
              className="password-toggle"
              type="button"
              onClick={() => setShowConfirmPassword((visible) => !visible)}
              aria-label={showConfirmPassword ? "Hide confirmation" : "Show confirmation"}
              aria-pressed={showConfirmPassword}
            >
              {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          }
        />

        <Controller control={control} name="genres" render={({ field }) =>
          <GenrePicker value={field.value} onChange={field.onChange} error={errors.genres?.message} />} />

        {formError ? <div className="form-error" role="alert">{formError}</div> : null}

        <Button type="submit" className="submit-button" disabled={isSubmitting}>
          {isSubmitting ? <><Spinner label="Creating account" /> Creating account</> : <>Create account <ArrowRight size={17} /></>}
        </Button>
        <p className="form-note">Your account is personal. We’ll never ask you to choose an admin role.</p>
      </form>

      <p className="auth-switch">
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </AuthShell>
  );
}
