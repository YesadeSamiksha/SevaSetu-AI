"use client";

import { motion } from "motion/react";
import {
  ArrowRight,
  BarChart2,
  Brain,
  Headphones,
  MessageSquare,
  Zap,
} from "lucide-react";

const steps = [
  {
    icon: MessageSquare,
    iconColor: "text-primary",
    title: "Customer Message",
    description: "Submitted via portal, voice, or chat in any language.",
  },
  {
    icon: Brain,
    iconColor: "text-accent-text",
    title: "AI Understanding",
    description: "Detects intent, urgency, order ID, and SLA priority.",
  },
  {
    icon: Zap,
    iconColor: "text-primary",
    title: "Smart Resolution",
    description: "Auto-resolves routine cases or prepares a verified draft.",
  },
  {
    icon: Headphones,
    iconColor: "text-accent-text",
    title: "Human Support",
    description: "Specialists step in with full context and one-click actions.",
  },
  {
    icon: BarChart2,
    iconColor: "text-primary",
    title: "Insights",
    description: "Leaders track SLA compliance, root causes, and team load.",
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="bg-surface border-y border-border py-16 lg:py-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4 }}
          className="max-w-2xl flex flex-col gap-3"
        >
          <h2 className="font-headline text-headline-lg text-dark-text">
            How It Works
          </h2>
          <p className="font-body text-body-lg text-secondary-text">
            A structured resolution pipeline that keeps customers informed and
            teams focused.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-stretch">
          {steps.map(({ icon: Icon, iconColor, title, description }, index) => (
            <motion.div
              key={title}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, delay: index * 0.08 }}
              whileHover={{ y: -3 }}
              className="bg-background border border-border rounded-md p-5 flex flex-col gap-2 hover:border-primary/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <Icon className={`h-5 w-5 ${iconColor}`} aria-hidden="true" />
                {index < steps.length - 1 && (
                  <ArrowRight
                    className="h-[18px] w-[18px] text-secondary-text hidden md:inline-block"
                    aria-hidden="true"
                  />
                )}
              </div>
              <h3 className="font-title text-title-md text-dark-text">{title}</h3>
              <p className="font-body text-body-sm text-secondary-text">
                {description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
