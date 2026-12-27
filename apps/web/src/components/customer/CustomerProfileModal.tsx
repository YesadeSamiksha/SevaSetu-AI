"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, User, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { CustomerProfile, LanguageCapability } from "@/lib/api/customer";
import type { CustomerUiDictionary } from "@/lib/i18n/customer-ui";
import type { LanguageCode } from "@/types/dashboard";

interface CustomerProfileModalProps {
  open: boolean;
  profile: CustomerProfile;
  languages: LanguageCapability[];
  responseLanguage: LanguageCode;
  spokenLanguage: LanguageCode;
  t: CustomerUiDictionary;
  onClose: () => void;
  onSave: (payload: {
    full_name: string;
    preferred_language: LanguageCode;
    spoken_language: LanguageCode;
  }) => Promise<string | null>;
}

export function CustomerProfileModal({
  open,
  profile,
  languages,
  responseLanguage,
  spokenLanguage,
  t,
  onClose,
  onSave,
}: CustomerProfileModalProps) {
  const [fullName, setFullName] = useState(profile.full_name);
  const [prefLang, setPrefLang] = useState<LanguageCode>(responseLanguage);
  const [spokenLang, setSpokenLang] = useState<LanguageCode>(spokenLanguage);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, isSaving, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = fullName.trim();
    if (trimmed.length < 2) {
      setError(t.errNameLen);
      return;
    }
    setError(null);
    setIsSaving(true);
    const errMsg = await onSave({
      full_name: trimmed,
      preferred_language: prefLang,
      spoken_language: spokenLang,
    });
    setIsSaving(false);
    if (errMsg) {
      setError(errMsg);
    } else {
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.profileTitle}
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-text/40 p-3 sm:p-4"
    >
      <div className="w-full max-w-md bg-surface border border-border rounded-md shadow-lg overflow-hidden">
        <div className="px-4 py-3.5 border-b border-border bg-background flex items-center justify-between">
          <div className="flex items-center gap-2">
            <User className="h-5 w-5 text-primary" aria-hidden="true" />
            <h3 className="font-title text-title-md text-dark-text">
              {t.profileTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label={t.cancel}
            className="p-1 rounded text-secondary-text hover:text-dark-text cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 flex flex-col gap-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded bg-error-container text-on-error-container border border-border flex items-start gap-2 text-body-sm"
            >
              <AlertCircle className="h-4 w-4 text-error shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label
              htmlFor="cust-profile-name"
              className="font-label text-label-md text-dark-text"
            >
              {t.fullNameLabel}
            </label>
            <input
              id="cust-profile-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={isSaving}
              className="px-3 py-2 rounded bg-background border border-border text-dark-text font-body text-body-md focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="cust-profile-resp-lang"
              className="font-label text-label-md text-dark-text"
            >
              {t.responseLanguageLabel}
            </label>
            <select
              id="cust-profile-resp-lang"
              value={prefLang}
              onChange={(e) => setPrefLang(e.target.value as LanguageCode)}
              disabled={isSaving}
              className="px-3 py-2 rounded bg-background border border-border text-dark-text font-body text-body-md focus:border-primary focus:outline-none"
            >
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="cust-profile-spoken-lang"
              className="font-label text-label-md text-dark-text"
            >
              {t.spokenLanguageLabel}
            </label>
            <select
              id="cust-profile-spoken-lang"
              value={spokenLang}
              onChange={(e) => setSpokenLang(e.target.value as LanguageCode)}
              disabled={isSaving}
              className="px-3 py-2 rounded bg-background border border-border text-dark-text font-body text-body-md focus:border-primary focus:outline-none"
            >
              {languages
                .filter((l) => l.stt)
                .map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isSaving}
              onClick={onClose}
            >
              {t.cancel}
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={isSaving}>
              {isSaving ? t.saving : t.saveProfile}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
