import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { HeroSection } from "@/components/landing/HeroSection";
import { CapabilityStrip } from "@/components/landing/CapabilityStrip";
import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { HowItWorksSection } from "@/components/landing/HowItWorksSection";
import { RolesSection } from "@/components/landing/RolesSection";
import { WhySection } from "@/components/landing/WhySection";
import { FinalCtaSection } from "@/components/landing/FinalCtaSection";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <HeroSection />
        <CapabilityStrip />
        <FeaturesSection />
        <HowItWorksSection />
        <RolesSection />
        <WhySection />
        <FinalCtaSection />
      </main>
      <Footer />
    </div>
  );
}
