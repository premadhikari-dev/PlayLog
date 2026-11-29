import { RegisterForm } from "@/components/auth/RegisterForm";

// The page waits on the client session bootstrap before showing its form.
export const instant = false;

export default function RegisterPage() {
  return <RegisterForm />;
}
