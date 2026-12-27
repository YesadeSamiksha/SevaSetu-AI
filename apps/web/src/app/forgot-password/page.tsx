"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, KeyRound, Mail } from "lucide-react";
import { AuthShell } from "@/components/layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { FormInput } from "@/components/ui/FormInput";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Email address is required.");
      setSubmitted(false);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      setSubmitted(false);
      return;
    }
    setError(undefined);
    setSubmitted(true);
  };

  return (
    <AuthShell topActionLabel="Sign in" topActionHref="/login">
      <div className="flex flex-col gap-2 text-center items-center">
        <div className="w-10 h-10 rounded-full bg-primary-container text-primary flex items-center justify-center mb-1">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="font-headline text-headline-md text-dark-text">
          Reset your password
        </h1>
        <p className="font-body text-body-md text-secondary-text text-pretty">
          Enter the email associated with your account and we will send a
          password reset link.
        </p>
      </div>

      <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <FormInput
          id="reset-email"
          label="Email"
          type="email"
          icon={Mail}
          autoComplete="email"
          inputMode="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError(undefined);
          }}
          error={error}
          required
        />

        <Button type="submit" variant="primary" size="lg" className="mt-1 w-full">
          Send reset link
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
          <p className="font-body text-body-sm">
            If an account exists for that email, a reset link has been sent.
            Please check your inbox. (UI preview only — no email is sent.)
          </p>
        </div>
      )}

      <div className="pt-4 border-t border-border text-center">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 font-label text-label-md text-secondary-text hover:text-dark-text"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to sign in
        </Link>
      </div>
    </AuthShell>
  );
}
