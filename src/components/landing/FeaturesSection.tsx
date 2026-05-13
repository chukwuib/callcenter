import { Phone, BarChart3, Users, Shield, Globe, Zap, HeadphonesIcon, Settings } from "lucide-react";

const features = [
  { icon: Phone, title: "Automatic Call Distribution", desc: "Skills-based, round-robin, and priority routing across voice, email, and social channels." },
  { icon: BarChart3, title: "Real-Time Analytics", desc: "Live dashboards with SLA tracking, CSAT scores, and agent performance metrics." },
  { icon: Users, title: "Workforce Management", desc: "Schedule optimization, adherence tracking, and forecasting for peak efficiency." },
  { icon: Shield, title: "Quality Assurance", desc: "Call recording, screen capture, and automated scoring for consistent service." },
  { icon: Globe, title: "Omnichannel Routing", desc: "Unified routing for calls, emails, WhatsApp, Facebook, Instagram, and Twitter." },
  { icon: Zap, title: "AI-Powered Assist", desc: "Real-time sentiment analysis, suggested responses, and auto-disposition." },
  { icon: HeadphonesIcon, title: "IVR Builder", desc: "Drag-and-drop IVR flow designer with speech recognition and DTMF support." },
  { icon: Settings, title: "CRM Integration", desc: "Native connectors for Salesforce, HubSpot, Zoho, and custom REST APIs." },
];

export default function FeaturesSection() {
  return (
    <section className="py-24 px-6 -mt-32">
      <div className="container mx-auto">
        <div className="text-center mb-16 scroll-reveal">
          <div className="inline-block text-xs font-semibold uppercase tracking-widest text-primary mb-4">Platform Capabilities</div>
          <h2 className="text-balance mb-6">Everything You Need to Run a World-Class Contact Center</h2>
          <p className="text-muted-foreground max-w-lg mx-auto leading-relaxed">
            From intelligent routing to AI-powered agent assist, PulsePoint.ng delivers the complete toolkit for modern customer engagement.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {features.map((f, i) => (
            <div
              key={f.title}
              className="scroll-reveal stat-card group cursor-default"
              style={{ transitionDelay: `${i * 80}ms` }}
            >
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors duration-200">
                <f.icon className="w-5 h-5 text-primary" />
              </div>
              <h4 className="font-display font-semibold text-sm mb-2">{f.title}</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}