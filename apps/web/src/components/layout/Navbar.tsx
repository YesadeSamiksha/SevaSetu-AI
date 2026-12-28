"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { LinkButton } from "@/components/ui/Button";

const navLinks = [
  { label: "Features", href: "#features" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Solutions", href: "#solutions" },
  { label: "About", href: "#about" },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-30 bg-surface border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-2.5 shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded"
        >
          <BrandLogo size={28} />
          <span className="font-headline text-headline-sm text-dark-text tracking-tight">
            Seva Setu AI
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-8" aria-label="Primary">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="font-body text-body-md text-secondary-text hover:text-dark-text transition-colors duration-state-change"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <LinkButton href="/widget" variant="secondary" size="sm">
            Try Widget
          </LinkButton>
          <LinkButton href="/login" variant="tertiary" size="sm">
            Sign In
          </LinkButton>
          <LinkButton href="/register" variant="primary" size="md">
            Get Started
          </LinkButton>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
          className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded border border-border bg-surface text-dark-text hover:bg-surface-subtle"
        >
          {mobileOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-border bg-surface px-4 py-4 flex flex-col gap-3">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className="py-2 font-body text-body-md text-dark-text"
            >
              {link.label}
            </a>
          ))}
          <div className="pt-3 border-t border-border flex flex-col gap-2">
            <LinkButton
              href="/widget"
              variant="secondary"
              size="lg"
              className="w-full"
            >
              Try Live Widget
            </LinkButton>
            <LinkButton
              href="/login"
              variant="secondary"
              size="lg"
              className="w-full"
            >
              Sign In
            </LinkButton>
            <LinkButton
              href="/register"
              variant="primary"
              size="lg"
              className="w-full"
            >
              Get Started
            </LinkButton>
          </div>
        </div>
      )}
    </header>
  );
}
