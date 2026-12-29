"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Lock, Mail } from "lucide-react";
import { AuthShell } from "@/components/layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { FormInput } from "@/components/ui/FormInput";
import {
  fetchCurrentUser,
  getDashboardPathForRole,
  loginUser,
} from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { clearAuthToken, saveAuthToken } from "@/lib/auth-storage";

interface DemoAccount {
  label: string;
  email: string;
  password: string;
}

// Demo sign-ins come from the deployment settings, never from the repository.
// A button only shows when both of its values are set.
const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: "Employee demo",
    email: process.env.NEXT_PUBLIC_DEMO_EMPLOYEE_EMAIL ?? "",
    password: process.env.NEXT_PUBLIC_DEMO_EMPLOYEE_PASSWORD ?? "",
  },
  {
    label: "Admin demo",
    email: process.env.NEXT_PUBLIC_DEMO_ADMIN_EMAIL ?? "",
    password: process.env.NEXT_PUBLIC_DEMO_ADMIN_PASSWORD ?? "",
  },
].filter((account) => account.email && account.password);

interface LoginErrors {
  email?: string;
  password?: string;
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState<LoginErrors>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [registeredNotice, setRegisteredNotice] = useState(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("registered") === "1"
      : false
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = (): LoginErrors => {
    const nextErrors: LoginErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      nextErrors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (!password) {
      nextErrors.password = "Password is required.";
    }
    return nextErrors;
  };

  const signIn = async (
    credentials: { email: string; password: string },
    remember: boolean
  ) => {
    setIsSubmitting(true);
    try {
      const loginRes = await loginUser(credentials);
      saveAuthToken(loginRes.access_token, remember);

      const me = await fetchCurrentUser(loginRes.access_token);
      setIsSubmitting(false);
      window.location.replace(getDashboardPathForRole(me.role));
    } catch (err) {
      clearAuthToken();
      if (err instanceof ApiError) {
        setApiError(err.message);
      } else {
        setApiError("Sign in failed. Please check your credentials and try again.");
      }
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const nextErrors = validate();
    setErrors(nextErrors);
    setApiError(null);
    setRegisteredNotice(false);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    await signIn({ email: email.trim(), password }, rememberMe);
  };

  const handleDemoSignIn = async (account: DemoAccount) => {
    if (isSubmitting) return;

    setErrors({});
    setApiError(null);
    setRegisteredNotice(false);
    await signIn({ email: account.email, password: account.password }, false);
  };

  return (
    <AuthShell topActionLabel="Create account" topActionHref="/register">
      <div className="flex flex-col gap-1.5 text-center">
        <h1 className="font-headline text-headline-md text-dark-text">
          Sign in to your workspace
        </h1>
        <p className="font-body text-body-md text-secondary-text">
          From Customer Complaints to Intelligent Resolutions.
        </p>
      </div>

      {registeredNotice && (
        <div
          role="status"
          className="p-3.5 rounded bg-success-container text-on-success-container border border-border flex items-start gap-2.5"
        >
          <CheckCircle2
            className="h-4 w-4 text-accent-text shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <p className="font-body text-body-sm">
            Account created successfully. Sign in with your email and password.
          </p>
        </div>
      )}

      {apiError && (
        <div
          role="alert"
          className="p-3.5 rounded bg-error-container text-on-error-container border border-border flex items-start gap-2.5"
        >
          <AlertCircle
            className="h-4 w-4 text-error shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <p className="font-body text-body-sm">{apiError}</p>
        </div>
      )}

      <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <FormInput
          id="login-email"
          label="Email"
          type="email"
          icon={Mail}
          autoComplete="email"
          inputMode="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
          }}
          error={errors.email}
          required
        />

        <FormInput
          id="login-password"
          label="Password"
          type="password"
          icon={Lock}
          enablePasswordToggle
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errors.password) {
              setErrors((prev) => ({ ...prev, password: undefined }));
            }
          }}
          error={errors.password}
          required
        />

        <div className="flex items-center justify-between gap-2 pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded-sm border-border-strong text-primary focus:ring-primary"
            />
            <span className="font-body text-body-sm text-secondary-text">
              Remember me
            </span>
          </label>
          <Link
            href="/forgot-password"
            className="font-label text-label-md text-primary hover:text-primary-hover"
          >
            Forgot password?
          </Link>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={isSubmitting}
          className="mt-2 w-full"
        >
          {isSubmitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      {DEMO_ACCOUNTS.length > 0 && (
        <div className="pt-4 border-t border-border flex flex-col gap-3">
          <p className="font-body text-body-sm text-secondary-text text-center">
            Just exploring? Sign in with one click.
          </p>
          <div className="flex gap-3">
            {DEMO_ACCOUNTS.map((account) => (
              <Button
                key={account.label}
                type="button"
                variant="secondary"
                disabled={isSubmitting}
                onClick={() => handleDemoSignIn(account)}
                className="flex-1"
              >
                {account.label}
              </Button>
            ))}
          </div>
        </div>
      )}

      <div className="pt-4 border-t border-border text-center">
        <p className="font-body text-body-sm text-secondary-text">
          New to Seva Setu AI?
          <Link
            href="/register"
            className="font-label text-label-md text-primary hover:text-primary-hover ml-1"
          >
            Create an account
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
