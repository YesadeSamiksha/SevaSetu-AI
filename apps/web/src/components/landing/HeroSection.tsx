"use client";

import { motion } from "motion/react";
import { Sparkles } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";

export function HeroSection() {
  return (
    <section className="bg-surface border-b border-border overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        <div className="lg:col-span-5 flex flex-col gap-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-accent-container text-on-accent-container border border-border"
          >
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-accent" />
            </span>
            <span className="font-label text-label-sm">
              From Customer Complaints to Intelligent Resolutions
            </span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="font-headline text-display-lg-mobile md:text-display-lg text-dark-text text-balance"
          >
            Customer Support, Made Smarter.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.16 }}
            className="font-body text-body-lg text-secondary-text text-pretty max-w-prose"
          >
            Deliver faster resolutions with multilingual AI, intelligent
            complaint management and seamless human support.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.24 }}
            className="flex flex-wrap items-center gap-3 pt-1"
          >
            <LinkButton href="/register" variant="primary" size="lg">
              Get Started
            </LinkButton>
            <LinkButton href="#solutions" variant="secondary" size="lg">
              Explore Platform
            </LinkButton>
          </motion.div>
        </div>

        {/* Product Dashboard Preview with Live Triage Flow Animation */}
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 26, delay: 0.18 }}
          className="lg:col-span-7"
        >
          <div className="bg-background border border-border rounded-md p-3 sm:p-4 shadow-sm">
            <div className="bg-surface border border-border rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-4 bg-background">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-border-strong" aria-hidden="true" />
                  <span className="w-2.5 h-2.5 rounded-full bg-border-strong" aria-hidden="true" />
                  <span className="w-2.5 h-2.5 rounded-full bg-border-strong" aria-hidden="true" />
                  <span className="ml-2 font-label text-label-md text-secondary-text">
                    Employee Workspace — Active Queue
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" aria-hidden="true" />
                  AI Auto-Triage Active
                </span>
              </div>

              <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-title text-title-md text-dark-text">
                      Priority Tickets
                    </span>
                    <span className="font-mono text-mono-sm text-secondary-text tabular-nums">
                      SLA 98.4%
                    </span>
                  </div>

                  <div className="border border-border rounded divide-y divide-border">
                    {[
                      {
                        code: "#SS-4821",
                        title: "Duplicate invoice charge",
                        meta: "Hindi → English • Billing Team",
                        badge: "18m SLA",
                        badgeClass: "bg-error-container text-on-error-container",
                        active: true,
                      },
                      {
                        code: "#SS-4819",
                        title: "Shipment address correction",
                        meta: "English • Logistics Queue",
                        badge: "AI Resolved",
                        badgeClass: "bg-success-container text-on-success-container",
                        active: false,
                      },
                      {
                        code: "#SS-4815",
                        title: "Account verification delay",
                        meta: "Tamil → English • Onboarding",
                        badge: "In Progress",
                        badgeClass: "bg-info-container text-on-info-container",
                        active: false,
                      },
                    ].map((row, idx) => (
                      <motion.div
                        key={row.code}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.35, delay: 0.35 + idx * 0.12 }}
                        className={`p-3 flex items-center justify-between gap-3 ${
                          row.active ? "bg-primary-container/30" : ""
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-mono text-mono-sm tabular-nums ${
                                row.active ? "text-primary" : "text-secondary-text"
                              }`}
                            >
                              {row.code}
                            </span>
                            <span className="font-label text-label-sm text-dark-text">
                              {row.title}
                            </span>
                          </div>
                          <p className="font-body text-body-sm text-secondary-text mt-0.5">
                            {row.meta}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-full font-label text-label-sm tabular-nums ${row.badgeClass}`}
                        >
                          {row.badge}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                </div>

                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.55 }}
                  className="border border-border rounded p-3.5 bg-background flex flex-col justify-between gap-3"
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-1.5 text-accent-text">
                      <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
                      <span className="font-label text-label-md">AI Summary</span>
                    </div>
                    <p className="font-body text-body-sm text-secondary-text">
                      Customer was billed twice on order #ORD-9102. Policy #B-12
                      qualifies for instant refund.
                    </p>
                  </div>
                  <div className="pt-2 border-t border-border flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-sm text-dark-text">
                        Confidence
                      </span>
                      <span className="font-mono text-mono-sm text-accent-text tabular-nums">
                        96%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: "96%" }}
                        transition={{ duration: 0.9, delay: 0.65, ease: "easeOut" }}
                        className="h-full rounded-full bg-accent"
                      />
                    </div>
                    <span className="w-full py-1.5 px-2.5 rounded bg-primary-container text-primary text-center font-label text-label-sm">
                      Apply Resolution
                    </span>
                  </div>
                </motion.div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
