"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LoginScreen } from "@/features/auth/login-screen";
import styles from "@/features/auth/login-screen.module.css";
import { ApiClientError } from "@/lib/api/client";
import { getDashboardPath } from "@/lib/auth/dashboard-path";
import { useAuth } from "@/providers/auth-provider";

export default function LoginPage() {
  const router = useRouter();
  const { user, isLoading, login } = useAuth();
  const [keepForm, setKeepForm] = useState(false);

  useEffect(() => {
    if (!isLoading && user && !keepForm) {
      router.replace(getDashboardPath(user.role));
    }
  }, [isLoading, keepForm, router, user]);

  async function onSubmit(values: { email: string; password: string }) {
    try {
      const signedIn = await login(values.email, values.password);
      setKeepForm(true);
      window.setTimeout(() => {
        router.replace(getDashboardPath(signedIn.role));
      }, 700);
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        throw new Error("Invalid email or password");
      }
      if (error instanceof ApiClientError && error.status >= 500) {
        throw new Error("The server could not sign you in. This is not a wrong password. Try again in a moment.");
      }
      throw new Error("Unable to reach the server. Check your connection and try again.");
    }
  }

  if ((isLoading || user) && !keepForm) {
    return <div className={styles.boot} />;
  }

  return <LoginScreen onSubmit={onSubmit} />;
}
