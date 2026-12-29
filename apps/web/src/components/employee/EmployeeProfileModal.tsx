"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Briefcase, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { AuthUser } from "@/lib/api/auth";
import type { EmployeeProfileUpdatePayload } from "@/lib/api/employee";

interface EmployeeProfileModalProps {
  open: boolean;
  profile: AuthUser;
  onClose: () => void;
  onSave: (payload: EmployeeProfileUpdatePayload) => Promise<string | null>;
}

const DEPARTMENTS = [
  "general",
  "billing",
  "delivery",
  "technical",
  "account",
] as const;

export function EmployeeProfileModal({
  open,
  profile,
  onClose,
  onSave,
}: EmployeeProfileModalProps) {
  const [department, setDepartment] = useState(profile.department ?? "general");
  const [skillsText, setSkillsText] = useState(
    (profile.skills ?? []).join(", ")
  );
  const [qualsText, setQualsText] = useState(
    (profile.qualifications ?? []).join(", ")
  );
  const [langsText, setLangsText] = useState(
    (profile.languages ?? ["en"]).join(", ")
  );
  const [proficiencyText, setProficiencyText] = useState(
    Object.entries(profile.language_proficiency ?? {})
      .map(([k, v]) => `${k}:${v}`)
      .join(", ")
  );
  const [isAvailable, setIsAvailable] = useState(
    profile.is_available ?? true
  );
  const [maxCapacity, setMaxCapacity] = useState(
    String(profile.max_capacity ?? 10)
  );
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

  const parseCsv = (raw: string) =>
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cap = Number(maxCapacity);
    if (!Number.isInteger(cap) || cap < 1 || cap > 100) {
      setError("Max capacity must be an integer between 1 and 100.");
      return;
    }
    const langs = parseCsv(langsText);
    if (langs.length === 0) {
      setError("Specify at least one language code (e.g., en, hi, mr).");
      return;
    }
    const proficiencyMap: Record<string, string> = {};
    for (const entry of parseCsv(proficiencyText)) {
      const [code, level] = entry.split(":").map((s) => s.trim());
      if (code && level) proficiencyMap[code] = level;
    }

    setError(null);
    setIsSaving(true);
    const errMsg = await onSave({
      department,
      skills: parseCsv(skillsText),
      qualifications: parseCsv(qualsText),
      languages: langs,
      language_proficiency: proficiencyMap,
      is_available: isAvailable,
      max_capacity: cap,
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
      aria-label="Employee Routing Profile"
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-text/40 p-3 sm:p-4"
    >
      <div className="w-full max-w-md bg-surface border border-border rounded-md shadow-lg overflow-hidden">
        <div className="px-4 py-3.5 border-b border-border bg-background flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Briefcase className="h-5 w-5 text-primary" aria-hidden="true" />
            <h3 className="font-title text-title-md text-dark-text">
              Specialist Routing Profile
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close"
            className="p-1 rounded text-secondary-text hover:text-dark-text cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 flex flex-col gap-3.5">
          {error && (
            <div
              role="alert"
              className="p-3 rounded bg-error-container text-on-error-container border border-border flex items-start gap-2 text-body-sm"
            >
              <AlertCircle className="h-4 w-4 text-error shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="emp-dept"
                className="font-label text-label-sm text-dark-text"
              >
                Department
              </label>
              <select
                id="emp-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                disabled={isSaving}
                className="px-3 py-1.5 rounded bg-background border border-border text-dark-text text-body-sm capitalize"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="emp-cap"
                className="font-label text-label-sm text-dark-text"
              >
                Max Capacity (1–100)
              </label>
              <input
                id="emp-cap"
                type="number"
                min={1}
                max={100}
                value={maxCapacity}
                onChange={(e) => setMaxCapacity(e.target.value)}
                disabled={isSaving}
                className="px-3 py-1.5 rounded bg-background border border-border text-dark-text text-body-sm"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="emp-skills"
              className="font-label text-label-sm text-dark-text"
            >
              Skills (comma-separated)
            </label>
            <input
              id="emp-skills"
              type="text"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="e.g., billing, refund, networking"
              disabled={isSaving}
              className="px-3 py-1.5 rounded bg-background border border-border text-dark-text text-body-sm"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="emp-quals"
              className="font-label text-label-sm text-dark-text"
            >
              Qualifications (comma-separated)
            </label>
            <input
              id="emp-quals"
              type="text"
              value={qualsText}
              onChange={(e) => setQualsText(e.target.value)}
              placeholder="e.g., accounting, ccna"
              disabled={isSaving}
              className="px-3 py-1.5 rounded bg-background border border-border text-dark-text text-body-sm"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="emp-langs"
              className="font-label text-label-sm text-dark-text"
            >
              Languages Spoken (comma-separated codes)
            </label>
            <input
              id="emp-langs"
              type="text"
              value={langsText}
              onChange={(e) => setLangsText(e.target.value)}
              placeholder="e.g., en, hi, mr"
              disabled={isSaving}
              className="px-3 py-1.5 rounded bg-background border border-border text-dark-text text-body-sm"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="emp-proficiency"
              className="font-label text-label-sm text-dark-text"
            >
              Language Proficiency (e.g., mr:native, hi:fluent)
            </label>
            <input
              id="emp-proficiency"
              type="text"
              value={proficiencyText}
              onChange={(e) => setProficiencyText(e.target.value)}
              placeholder="e.g., mr:native, en:fluent"
              disabled={isSaving}
              className="px-3 py-1.5 rounded bg-background border border-border text-dark-text text-body-sm"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-body-sm text-dark-text cursor-pointer">
            <input
              type="checkbox"
              checked={isAvailable}
              onChange={(e) => setIsAvailable(e.target.checked)}
              disabled={isSaving}
            />
            <span>Available for automatic ticket assignment</span>
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isSaving}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={isSaving}>
              {isSaving ? "Saving…" : "Save Profile"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
