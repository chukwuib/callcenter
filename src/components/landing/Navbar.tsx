import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Phone, Menu, X } from "lucide-react";
import { useState } from "react";

export default function Navbar() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  return (
    <nav className="sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b border-border/50">
      <div className="container mx-auto px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate("/")}>
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Phone className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="font-display font-bold text-lg">PulsePoint.ng</span>
        </div>
        <div className="hidden md:flex items-center gap-8 text-sm font-medium text-muted-foreground">
          <a href="#features" className="hover:text-foreground transition-colors">Features</a>
          <a href="#stats" className="hover:text-foreground transition-colors">Performance</a>
          <a href="#team" className="hover:text-foreground transition-colors">Team</a>
        </div>
        <div className="hidden md:flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate("/login")} className="active:scale-[0.97] transition-transform">
            Sign In
          </Button>
          <Button size="sm" onClick={() => navigate("/login")} className="bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.97] transition-all">
            Start Free Trial
          </Button>
        </div>
        <button className="md:hidden" onClick={() => setOpen(!open)}>
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>
      {open && (
        <div className="md:hidden border-t border-border px-6 py-4 space-y-3 bg-background">
          <a href="#features" className="block text-sm py-2" onClick={() => setOpen(false)}>Features</a>
          <a href="#stats" className="block text-sm py-2" onClick={() => setOpen(false)}>Performance</a>
          <Button className="w-full bg-primary text-primary-foreground" onClick={() => { setOpen(false); navigate("/login"); }}>Sign In</Button>
        </div>
      )}
    </nav>
  );
}
