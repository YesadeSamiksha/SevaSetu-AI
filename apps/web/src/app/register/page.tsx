"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Mail } from "lucide-react";
import { AuthShell } from "@/components/layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { FormInput } from "@/components/ui/FormInput";
import { registerUser } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";

type UserRole = "customer";

interface RegisterErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const role: UserRole = "customer";
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = (): RegisterErrors => {
    const nextErrors: RegisterErrors = {};
    if (!fullName.trim() || fullName.trim().length < 2) {
      nextErrors.fullName = "Full name must be at least 2 characters.";
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      nextErrors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (!password) {
      nextErrors.password = "Password is required.";
    } else if (password.length < 8) {
      nextErrors.password = "Password must be at least 8 characters.";
    }
    if (!confirmPassword) {
      nextErrors.confirmPassword = "Please confirm your password.";
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }
    return nextErrors;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const nextErrors = validate();
    setErrors(nextErrors);
    setApiError(null);
    setSuccessMessage(null);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await registerUser({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        role,
      });
      setSuccessMessage(
        `${response.message} Redirecting to sign in…`
      );
      setTimeout(() => {
        router.push("/login?registered=1");
      }, 900);
    } catch (err) {
      if (err instanceof ApiError) {
        setApiError(err.message);
      } else {
        setApiError("Registration failed. Please try again.");
      }
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell topActionLabel="Sign in" topActionHref="/login">
      <div className="flex flex-col gap-1.5 text-center">
        <h1 className="font-headline text-headline-md text-dark-text">
          Create your account
        </h1>
        <p className="font-body text-body-md text-secondary-text">
          Join Seva Setu AI as a customer or support team employee.
        </p>
      </div>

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

      {successMessage && (
        <div
          role="status"
          className="p-3.5 rounded bg-success-container text-on-success-container border border-border flex items-start gap-2.5"
        >
          <CheckCircle2
            className="h-4 w-4 text-accent-text shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <p className="font-body text-body-sm">{successMessage}</p>
        </div>
      )}

      <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <FormInput
          id="register-name"
          label="Full name"
          type="text"
          autoComplete="name"
          placeholder="Ananya Verma"
          value={fullName}
          onChange={(e) => {
            setFullName(e.target.value);
            if (errors.fullName) {
              setErrors((prev) => ({ ...prev, fullName: undefined }));
            }
          }}
          error={errors.fullName}
          required
        />

        <FormInput
          id="register-email"
          label="Email"
          type="email"
          icon={Mail}
          autoComplete="email"
          inputMode="email"
          placeholder="ananya@company.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
          }}
          error={errors.email}
          required
        />

        <FormInput
          id="register-password"
          label="Password"
          type="password"
          enablePasswordToggle
          autoComplete="new-password"
          placeholder="Minimum 8 characters"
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

        <FormInput
          id="register-confirm-password"
          label="Confirm password"
          type="password"
          enablePasswordToggle
          autoComplete="new-password"
          placeholder="Re-enter your password"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (errors.confirmPassword) {
              setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
            }
          }}
          error={errors.confirmPassword}
          required
        />

        <p className="font-body text-body-xs text-secondary-text">
          Customer self-registration. Support specialist accounts are provisioned
          by your organization.
        </p>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={isSubmitting}
          className="mt-2 w-full"
        >
          {isSubmitting ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <div className="pt-4 border-t border-border text-center">
        <p className="font-body text-body-sm text-secondary-text">
          Already have an account?
          <Link
            href="/login"
            className="font-label text-label-md text-primary hover:text-primary-hover ml-1"
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
