"use client";

import { motion } from "motion/react";
import type { TicketCategoryShare } from "@/types/dashboard";

interface TicketCategoryCardProps {
  categories: TicketCategoryShare[];
  isLoading?: boolean;
  errorMessage?: string | null;
}

export function TicketCategoryCard({
  categories,
  isLoading = false,
  errorMessage = null,
}: TicketCategoryCardProps) {
  return (
    <article className="lg:col-span-4 bg-surface border border-border rounded-md p-5 flex flex-col justify-between gap-4">
      <div>
        <h2 className="font-title text-title-md text-dark-text">
          Ticket Category Distribution
        </h2>
        <p className="font-body text-body-sm text-secondary-text">
          Share of volume across primary queues
        </p>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-3">
          <div className="h-8 rounded skeleton-shimmer" />
          <div className="h-8 rounded skeleton-shimmer" />
          <div className="h-8 rounded skeleton-shimmer" />
        </div>
      ) : errorMessage ? (
        <div className="p-4 rounded border border-dashed border-border bg-background/60 text-center">
          <p className="font-body text-body-sm text-secondary-text">
            {errorMessage}
          </p>
        </div>
      ) : categories.length === 0 ? (
        <div className="p-4 rounded border border-dashed border-border bg-background/60 text-center">
          <p className="font-body text-body-sm text-secondary-text">
            No categorized tickets yet.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {categories.map((cat, idx) => (
            <div key={cat.label} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="font-body text-body-sm text-dark-text capitalize">
                  {cat.label}
                </span>
                <span className="font-mono text-mono-sm text-dark-text tabular-nums">
                  {cat.percentage}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${cat.percentage}%` }}
                  transition={{
                    duration: 0.7,
                    delay: idx * 0.1,
                    ease: "easeOut",
                  }}
                  className={`h-full rounded-full ${cat.barClass}`}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
