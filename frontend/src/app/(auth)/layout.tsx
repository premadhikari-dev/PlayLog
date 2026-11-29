import type { ReactNode } from "react";
import { GuestOnly } from "@/components/auth/RouteGuard";

// These routes wait for the HttpOnly-cookie session check before showing their forms.
export const instant = false;

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <GuestOnly>{children}</GuestOnly>;
}
