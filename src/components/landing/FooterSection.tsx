import { Phone } from "lucide-react";

export default function FooterSection() {
  return (
    <footer className="py-12 px-6 border-t border-border">
      <div className="container mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Phone className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="font-display font-bold text-lg">PulsePoint.ng</span>
        </div>
        <p className="text-sm text-muted-foreground">
          © 2026 PulsePoint.ng — Intelligent Contact Center Platform. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
