"use client";

import Link from "next/link";
import { ArrowLeft, Info, KeyRound } from "lucide-react";
import { AuthShell } from "@/components/layout/AuthShell";

export default function ForgotPasswordPage() {
  return (
    <AuthShell topActionLabel="Sign in" topActionHref="/login">
      <div className="flex flex-col gap-2 text-center items-center">
        <div className="w-10 h-10 rounded-full bg-primary-container text-primary flex items-center justify-center mb-1">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="font-headline text-headline-md text-dark-text">
          Password reset unavailable
        </h1>
        <p className="font-body text-body-md text-secondary-text text-pretty">
          Self-service password reset via email is not enabled in this
          environment.
        </p>
      </div>

      <div
        role="status"
        className="p-4 rounded bg-surface-subtle text-dark-text border border-border flex items-start gap-3"
      >
        <Info
          className="h-5 w-5 text-primary shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <p className="font-body text-body-sm text-secondary-text">
          Please contact your organization&apos;s support administrator to
          recover or update your account credentials.
        </p>
      </div>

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
