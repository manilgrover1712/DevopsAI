import { Hero } from "@/components/sections/Hero";
import { StatsBar } from "@/components/sections/StatsBar";
import { Integrations } from "@/components/sections/Integrations";
import { FeatureGrid } from "@/components/sections/FeatureGrid";
import { AssistantShowcase } from "@/components/sections/AssistantShowcase";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { Security } from "@/components/sections/Security";
import { Testimonials } from "@/components/sections/Testimonials";
import { PricingTeaser } from "@/components/sections/PricingTeaser";
import { FAQ } from "@/components/sections/FAQ";
import { CTASection } from "@/components/sections/CTASection";

export default function HomePage() {
  return (
    <>
      <Hero />
      <StatsBar />
      <Integrations />
      <FeatureGrid />
      <AssistantShowcase />
      <HowItWorks />
      <Security />
      <Testimonials />
      <PricingTeaser />
      <FAQ />
      <CTASection />
    </>
  );
}
