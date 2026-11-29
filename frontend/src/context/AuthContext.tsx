"use client";

import { createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import {
  currentUserRequest,
  loginRequest,
  logoutRequest,
  registerRequest,
  type LoginCredentials,
  type RegistrationDetails,
} from "@/lib/auth";
import type { UserProfile } from "@/types/auth";

export type AuthContextValue = {
  user: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  authError: string | null;
  login: (credentials: LoginCredentials) => Promise<UserProfile>;
  register: (details: RegistrationDetails) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<UserProfile | null>;
};

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const hasInitialized = useRef(false);

  const refreshUser = useCallback(async () => {
    try {
      const profile = await currentUserRequest();
      setUser(profile);
      setAuthError(null);
      return profile;
    } catch (error) {
      setUser(null);
      if (error instanceof ApiError && error.status === 401) {
        setAuthError(null);
      } else {
        setAuthError(error instanceof Error ? error.message : "Could not verify your session.");
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasInitialized.current) return;
    hasInitialized.current = true;
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (credentials: LoginCredentials) => {
    const profile = await loginRequest(credentials);
    setUser(profile);
    setAuthError(null);
    setIsLoading(false);
    return profile;
  }, []);

  const register = useCallback(async (details: RegistrationDetails) => {
    const profile = await registerRequest(details);
    setAuthError(null);
    return profile;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } finally {
      // Clear the visible session immediately, even if the API is temporarily offline.
      setUser(null);
      setAuthError(null);
      setIsLoading(false);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: user !== null,
      authError,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, isLoading, authError, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
