"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff, type LucideIcon } from "lucide-react";

interface FormInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "className"> {
  label: string;
  icon?: LucideIcon;
  error?: string;
  enablePasswordToggle?: boolean;
}

export function FormInput({
  label,
  icon: Icon,
  error,
  enablePasswordToggle = false,
  type = "text",
  id,
  ...props
}: FormInputProps) {
  const [showPassword, setShowPassword] = useState(false);

  const isPasswordField = enablePasswordToggle && type === "password";
  const resolvedType = isPasswordField
    ? showPassword
      ? "text"
      : "password"
    : type;

  const paddingLeft = Icon ? "pl-10" : "pl-3.5";
  const paddingRight = isPasswordField ? "pr-10" : "pr-3.5";

  return (
    <label className="flex flex-col gap-1.5" htmlFor={id}>
      <span className="font-label text-label-md text-dark-text">{label}</span>
      <div className="relative flex items-center">
        {Icon && (
          <Icon
            className="h-[18px] w-[18px] text-secondary-text absolute left-3 pointer-events-none"
            aria-hidden="true"
          />
        )}
        <input
          id={id}
          type={resolvedType}
          aria-invalid={Boolean(error)}
          className={`w-full ${paddingLeft} ${paddingRight} py-2.5 rounded bg-surface border text-dark-text placeholder:text-secondary-text font-body text-body-md focus:ring-2 focus:outline-none transition-colors duration-state-change ${
            error
              ? "border-error focus:border-error focus:ring-error/15"
              : "border-border focus:border-primary focus:ring-primary/15"
          }`}
          {...props}
        />
        {isPasswordField && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-2.5 text-secondary-text hover:text-dark-text p-1 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            {showPassword ? (
              <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
            ) : (
              <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      {error && (
        <span role="alert" className="font-body text-body-sm text-error">
          {error}
        </span>
      )}
    </label>
  );
}
