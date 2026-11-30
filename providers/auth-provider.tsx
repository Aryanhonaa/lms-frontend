"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getCurrentUser, login as loginRequest, logout as logoutRequest } from "@/lib/api/auth";
import { ApiClientError } from "@/lib/api/client";
import type { AuthUser } from "@/types/api";

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  connectionIssue: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  updateUser: (user: AuthUser) => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [connectionIssue, setConnectionIssue] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;

    function applyUser(next: AuthUser) {
      setUser((current) => {
        if (!current || current.id !== next.id) {
          return next;
        }
        return { ...next, avatarUrl: current.avatarUrl ?? next.avatarUrl };
      });
    }

    async function loadSession(attempt: number) {
      try {
        const payload = await getCurrentUser();
        if (cancelled) {
          return;
        }
        applyUser(payload.user);
        setConnectionIssue(false);
        setIsLoading(false);
      } catch (error) {
        if (cancelled) {
          return;
        }
        const status = error instanceof ApiClientError ? error.status : 0;
        if (status === 401) {
          setUser(null);
          setConnectionIssue(false);
          setIsLoading(false);
          return;
        }
        setConnectionIssue(true);
        setIsLoading(false);
        const delay = Math.min(400 * attempt, 4000);
        timer = window.setTimeout(() => {
          void loadSession(attempt + 1);
        }, delay);
      }
    }

    void loadSession(1);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const payload = await loginRequest(email, password);
    setUser(payload.user);
    return payload.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } catch (error) {
      if (!(error instanceof ApiClientError)) {
        throw error;
      }
    } finally {
      setUser(null);
    }
  }, []);

  const updateUser = useCallback((next: AuthUser) => {
    setUser(next);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      connectionIssue,
      login,
      logout,
      updateUser,
    }),
    [user, isLoading, connectionIssue, login, logout, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }

  return context;
}
