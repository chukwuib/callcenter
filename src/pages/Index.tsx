import { useScrollReveal } from "@/hooks/useScrollReveal";
import Navbar from "@/components/landing/Navbar";
import HeroSection from "@/components/landing/HeroSection";

import FeaturesSection from "@/components/landing/FeaturesSection";
import StatsSection from "@/components/landing/StatsSection";
import FooterSection from "@/components/landing/FooterSection";
import FloatingOvals from "@/components/landing/FloatingOvals";

const Index = () => {
  const scrollRef = useScrollReveal();

  return (
    <div ref={scrollRef} className="min-h-screen bg-background relative">
      <FloatingOvals />
      <Navbar />
      <HeroSection />
      <div id="features">
        <FeaturesSection />
      </div>
      <div id="stats">
        <StatsSection />
      </div>
      <FooterSection />
    </div>
  );
};

export default Index;
