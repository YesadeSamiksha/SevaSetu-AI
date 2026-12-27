import { LinkButton } from "@/components/ui/Button";

export function FinalCtaSection() {
  return (
    <section id="about" className="bg-surface border-t border-border py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-5">
        <h2 className="font-headline text-headline-lg text-dark-text">
          Better Support. Smarter Operations.
        </h2>
        <p className="font-body text-body-lg text-secondary-text max-w-xl">
          Equip your support organization with multilingual AI and structured
          human workflows built for enterprise reliability.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <LinkButton href="/register" variant="primary" size="lg">
            Get Started
          </LinkButton>
          <LinkButton href="/login" variant="secondary" size="lg">
            Sign In
          </LinkButton>
        </div>
      </div>
    </section>
  );
}
