import { Sparkles } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";

export function HeroSection() {
  return (
    <section className="bg-surface border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        <div className="lg:col-span-5 flex flex-col gap-6">
          <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-accent-container text-on-accent-container border border-border">
            <span
              className="w-1.5 h-1.5 rounded-full bg-accent"
              aria-hidden="true"
            />
            <span className="font-label text-label-sm">
              From Customer Complaints to Intelligent Resolutions
            </span>
          </div>

          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-dark-text text-balance">
            Customer Support, Made Smarter.
          </h1>

          <p className="font-body text-body-lg text-secondary-text text-pretty max-w-prose">
            Deliver faster resolutions with multilingual AI, intelligent
            complaint management and seamless human support.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <LinkButton href="/register" variant="primary" size="lg">
              Get Started
            </LinkButton>
            <LinkButton href="#solutions" variant="secondary" size="lg">
              Explore Platform
            </LinkButton>
          </div>
        </div>

        {/* Product Dashboard Preview */}
        <div className="lg:col-span-7">
          <div className="bg-background border border-border rounded-md p-3 sm:p-4 shadow-sm">
            <div className="bg-surface border border-border rounded overflow-hidden">
              {/* Preview Topbar */}
              <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-4 bg-background">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full bg-border-strong"
                    aria-hidden="true"
                  />
                  <span
                    className="w-2.5 h-2.5 rounded-full bg-border-strong"
                    aria-hidden="true"
                  />
                  <span
                    className="w-2.5 h-2.5 rounded-full bg-border-strong"
                    aria-hidden="true"
                  />
                  <span className="ml-2 font-label text-label-md text-secondary-text">
                    Employee Workspace — Active Queue
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-accent"
                    aria-hidden="true"
                  />
                  AI Auto-Triage Active
                </span>
              </div>

              {/* Preview Content */}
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
                    <div className="p-3 flex items-center justify-between gap-3 bg-primary-container/30">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-mono-sm text-primary tabular-nums">
                            #SS-4821
                          </span>
                          <span className="font-label text-label-sm text-dark-text">
                            Duplicate invoice charge
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-secondary-text mt-0.5">
                          Hindi → English • Billing Team
                        </p>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label text-label-sm tabular-nums">
                        18m SLA
                      </span>
                    </div>

                    <div className="p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-mono-sm text-secondary-text tabular-nums">
                            #SS-4819
                          </span>
                          <span className="font-label text-label-sm text-dark-text">
                            Shipment address correction
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-secondary-text mt-0.5">
                          English • Logistics Queue
                        </p>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                        AI Resolved
                      </span>
                    </div>

                    <div className="p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-mono-sm text-secondary-text tabular-nums">
                            #SS-4815
                          </span>
                          <span className="font-label text-label-sm text-dark-text">
                            Account verification delay
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-secondary-text mt-0.5">
                          Tamil → English • Onboarding
                        </p>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm">
                        In Progress
                      </span>
                    </div>
                  </div>
                </div>

                {/* AI Suggested Resolution Mini Panel */}
                <div className="border border-border rounded p-3.5 bg-background flex flex-col justify-between gap-3">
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
                    <span className="font-label text-label-sm text-dark-text">
                      Confidence: 96%
                    </span>
                    <span className="w-full py-1.5 px-2.5 rounded bg-primary-container text-primary text-center font-label text-label-sm">
                      Apply Resolution
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
