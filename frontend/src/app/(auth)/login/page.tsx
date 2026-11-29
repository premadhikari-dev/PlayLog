import { LoginForm } from "@/components/auth/LoginForm";

// The page waits on the client session bootstrap before showing its form.
export const instant = false;

type LoginPageProps = {
  searchParams: Promise<{ registered?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const justRegistered = params.registered === "1";
  return <LoginForm justRegistered={justRegistered} />;
}
