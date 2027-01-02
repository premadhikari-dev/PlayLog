import { apiRequest } from "@/lib/api";
import type { AuthPayload, UserProfile } from "@/types/auth";

export type LoginCredentials = {
  email: string;
  password: string;
};

export type RegistrationDetails = LoginCredentials & {
  name: string;
  genres: string[];
};

export async function loginRequest(credentials: LoginCredentials): Promise<UserProfile> {
  const result = await apiRequest<AuthPayload>("/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });
  return result.user;
}

export async function registerRequest(details: RegistrationDetails): Promise<UserProfile> {
  const result = await apiRequest<AuthPayload>("/auth/register", {
    method: "POST",
    body: JSON.stringify(details),
  });
  return result.user;
}

export async function logoutRequest(): Promise<void> {
  await apiRequest<{ message: string }>("/auth/logout", { method: "POST" });
}

export async function currentUserRequest(): Promise<UserProfile> {
  const result = await apiRequest<AuthPayload>("/auth/me");
  return result.user;
}
