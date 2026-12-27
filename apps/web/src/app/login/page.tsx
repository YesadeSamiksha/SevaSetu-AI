"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, Lock, Mail } from "lucide-react";
import { AuthShell } from "@/components/layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { FormInput } from "@/components/ui/FormInput";

interface LoginErrors {
  email?: string;
  password?: string;
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState<LoginErrors>({});
  const [submitted, setSubmitted] = useState(false);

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
    } else if (password.length < 6) {
      nextErrors.password = "Password must be at least 6 characters.";
    }
    return nextErrors;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setSubmitted(false);
      return;
    }
    setSubmitted(true);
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

        <Button type="submit" variant="primary" size="lg" className="mt-2 w-full">
          Sign in
        </Button>
      </form>

      {submitted && (
        <div
          role="status"
          className="p-4 rounded bg-success-container text-on-success-container border border-border flex items-start gap-3"
        >
          <CheckCircle2
            className="h-5 w-5 text-accent-text shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="flex flex-col gap-1">
            <p className="font-label text-label-md text-on-success-container">
              UI Preview Only — Validation Passed
            </p>
            <p className="font-body text-body-sm">
              Authentication is currently frontend-only. Backend sign-in will be
              connected in a later milestone.
            </p>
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
