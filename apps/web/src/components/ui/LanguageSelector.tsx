"use client";

import { Languages } from "lucide-react";
import type { LanguageCode, LanguageOption } from "@/types/dashboard";

interface LanguageSelectorProps {
  value: LanguageCode;
  options: LanguageOption[];
  onChange: (code: LanguageCode) => void;
  disabled?: boolean;
}

export function LanguageSelector({
  value,
  options,
  onChange,
  disabled = false,
}: LanguageSelectorProps) {
  return (
    <label
      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-border bg-background min-w-0 max-w-[150px] sm:max-w-none ${
        disabled ? "opacity-60 cursor-not-allowed" : ""
      }`}
    >
      <Languages
        className="h-[18px] w-[18px] text-secondary-text shrink-0"
        aria-hidden="true"
      />
      <span className="sr-only">Language</span>
      <select
        aria-label="Select language"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as LanguageCode)}
        className="bg-transparent border-0 p-0 pr-5 font-body text-body-sm text-dark-text focus:ring-0 focus:outline-none truncate cursor-pointer disabled:cursor-not-allowed"
      >
        {options.map((opt) => (
          <option key={opt.code} value={opt.code}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}
