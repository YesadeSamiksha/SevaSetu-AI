import Link from "next/link";
import { Layers, Mail } from "lucide-react";

export function Footer() {
  return (
    <footer
      id="contact"
      className="border-t border-slate-200 bg-slate-950 text-slate-300"
    >
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          {/* Brand */}
          <div className="md:col-span-2">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-900 text-white">
                <Layers className="h-5 w-5 text-teal-400" aria-hidden="true" />
              </span>
              <span className="text-lg font-bold tracking-tight text-white">
                Seva Setu <span className="text-blue-400">AI</span>
              </span>
            </Link>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
              From Customer Complaints to Intelligent Resolutions. An AI-powered
              multilingual customer support and workforce management platform.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3.5 py-2 text-xs text-slate-300">
              <Mail className="h-4 w-4 text-teal-400" aria-hidden="true" />
              <span>Contact: support@sevasetu-ai.example (Placeholder)</span>
            </div>
          </div>

          {/* Navigation */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Navigation
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <a href="#home" className="text-slate-400 transition hover:text-white">
                  Home
                </a>
              </li>
              <li>
                <a href="#features" className="text-slate-400 transition hover:text-white">
                  Features
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="text-slate-400 transition hover:text-white">
                  How It Works
                </a>
              </li>
              <li>
                <a href="#solutions" className="text-slate-400 transition hover:text-white">
                  Solutions
                </a>
              </li>
            </ul>
          </div>

          {/* Platform Sections */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Platform
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  href="/customer/dashboard"
                  className="text-slate-400 transition hover:text-white"
                >
                  Customer Portal
                </Link>
              </li>
              <li>
                <Link
                  href="/employee/dashboard"
                  className="text-slate-400 transition hover:text-white"
                >
                  Employee Workspace
                </Link>
              </li>
              <li>
                <Link
                  href="/admin/dashboard"
                  className="text-slate-400 transition hover:text-white"
                >
                  Admin Command Center
                </Link>
              </li>
              <li>
                <Link
                  href="/login"
                  className="text-slate-400 transition hover:text-white"
                >
                  Sign In
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-800/80 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>© 2026 Seva Setu AI. All rights reserved.</p>
          <p>AI First → Human When Needed → Continuous Intelligence</p>
        </div>
      </div>
    </footer>
  );
}
