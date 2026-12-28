"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { motion } from "motion/react";
import { BrandLogo } from "@/components/ui/BrandLogo";

interface AuthShellProps {
  topActionLabel: string;
  topActionHref: string;
  children: ReactNode;
}

export function AuthShell({
  topActionLabel,
  topActionHref,
  children,
}: AuthShellProps) {
  return (
    <div className="bg-background text-on-background font-body antialiased min-h-screen flex flex-col justify-between gap-6 p-4 sm:p-6">
      <header className="max-w-7xl w-full mx-auto flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded"
        >
          <BrandLogo size={28} />
          <span className="font-headline text-headline-sm text-dark-text">
            Seva Setu AI
          </span>
        </Link>
        <Link
          href={topActionHref}
          className="font-label text-label-lg text-primary hover:text-primary-hover"
        >
          {topActionLabel}
        </Link>
      </header>

      <main className="w-full max-w-md mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 320, damping: 28 }}
          className="bg-surface border border-border rounded-md p-6 sm:p-8 flex flex-col gap-6 shadow-sm"
        >
          {children}
        </motion.div>
      </main>

      <footer className="max-w-7xl w-full mx-auto text-center">
        <p className="font-body text-body-sm text-secondary-text">
          © 2026 Seva Setu AI • Enterprise Support &amp; Workforce Intelligence
        </p>
      </footer>
    </div>
  );
}
