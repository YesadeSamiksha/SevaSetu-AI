import { ArrowRight } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";

export function FinalCtaSection() {
  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-indigo-950 px-6 py-12 text-center shadow-lg sm:px-12 sm:py-16">
          <h2 className="mx-auto max-w-2xl text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Make Every Customer Interaction Count.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-indigo-200 sm:text-base">
            From multilingual intake to intelligent escalation and analytics,
            start building a faster, more accountable support operation.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
            <LinkButton href="/register" variant="secondary" size="lg">
              Get Started
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </LinkButton>
            <LinkButton
              href="/login"
              variant="outline"
              size="lg"
              className="border-indigo-700 bg-indigo-900/50 text-white hover:bg-indigo-900 hover:border-indigo-500"
            >
              Sign In
            </LinkButton>
          </div>
        </div>
      </div>
    </section>
  );
}
