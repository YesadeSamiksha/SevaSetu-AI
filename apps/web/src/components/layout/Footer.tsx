import Link from "next/link";
import { BrandLogo } from "@/components/ui/BrandLogo";

export function Footer() {
  return (
    <footer className="bg-background border-t border-border py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <BrandLogo size={22} />
            <span className="font-headline text-title-md text-dark-text">
              Seva Setu AI
            </span>
          </div>
          <p className="font-body text-body-sm text-secondary-text">
            From Customer Complaints to Intelligent Resolutions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 font-body text-body-sm text-secondary-text">
          <a href="#features" className="hover:text-dark-text">
            Features
          </a>
          <a href="#how-it-works" className="hover:text-dark-text">
            How It Works
          </a>
          <a href="#solutions" className="hover:text-dark-text">
            Solutions
          </a>
          <Link href="/login" className="hover:text-dark-text">
            Sign In
          </Link>
          <span>© 2026 Seva Setu AI</span>
        </div>
      </div>
    </footer>
  );
}
