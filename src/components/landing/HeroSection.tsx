import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Phone, Mail, MessageSquare, ArrowRight } from "lucide-react";
import heroPerson from "@/assets/hero-person.png";
export default function HeroSection() {
  const navigate = useNavigate();

  return (
    <section className="relative min-h-[45vh] flex items-center overflow-hidden z-10">
      <img
        src={heroPerson}
        alt="PulsePoint agent"
        className="absolute -top-8 -right-[525px] w-[1500px] xl:w-[1800px] h-auto object-contain z-0 pointer-events-none"
        style={{ filter: "drop-shadow(0 16px 40px rgba(5, 6, 9, 0.12))" }}
      />
      <div className="container mx-auto px-6 py-24">
        <div className="space-y-8 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-1.5 text-sm font-medium text-primary">
            <span className="status-dot status-available" />
            Live ACD Routing
          </div>
          <h1 className="text-balance">
            Intelligent Call Management Solution For{" "}
            <span className="text-primary">Modern</span> Teams
          </h1>
          <p className="text-lg text-muted-foreground max-w-lg leading-relaxed">
            PulsePoint.ng powers omnichannel contact centers with AI-driven automatic call distribution, 
            real-time analytics, and workforce management — all in one platform.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              size="lg"
              className="bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.97] transition-all duration-150 gap-2"
              onClick={() => navigate("/login")}
            >
              Get Started <ArrowRight className="w-4 h-4" />
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="border-primary/30 text-primary hover:bg-primary/5 active:scale-[0.97] transition-all duration-150"
              onClick={() => navigate("/login")}
            >
              Agent Login
            </Button>
          </div>
          <div className="flex gap-6 pt-4">
            {[
              { icon: Phone, label: "Voice", count: "24/7" },
              { icon: Mail, label: "Email", count: "Auto" },
              { icon: MessageSquare, label: "Social", count: "Live" },
            ].map((ch) => (
              <div key={ch.label} className="flex items-center gap-2 text-sm text-muted-foreground">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <ch.icon className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <div className="font-semibold text-foreground">{ch.count}</div>
                  <div className="text-xs">{ch.label}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}