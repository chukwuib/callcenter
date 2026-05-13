import { useState } from "react";

interface Bubble {
  id: number;
  color: string;
  size: number;
  x: number;
  y: number;
  duration: number;
  delay: number;
}

const COLORS = [
  "#050609",
  "#386FA4",
  "#F7C548",
  "#97EFE9",
  "#F65BE3",
];

export default function FloatingOvals() {
  const [bubbles] = useState<Bubble[]>(() =>
    Array.from({ length: 18 }, (_, i) => ({
      id: i,
      color: COLORS[i % COLORS.length],
      size: 30 + Math.random() * 100,
      x: Math.random() * 95,
      y: Math.random() * 100,
      duration: 12 + Math.random() * 14,
      delay: Math.random() * -18,
    }))
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden" aria-hidden="true">
      {bubbles.map((b) => {
        const half = b.size / 2;
        return (
          <div
            key={b.id}
            className="absolute rounded-full"
            style={{
              width: b.size,
              height: b.size,
              left: `${b.x}%`,
              top: `${b.y}%`,
              background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.35) 18%, ${b.color} 60%, ${b.color}cc 100%)`,
              boxShadow: `inset -${half * 0.15}px -${half * 0.15}px ${half * 0.4}px rgba(0,0,0,0.15), inset ${half * 0.08}px ${half * 0.08}px ${half * 0.25}px rgba(255,255,255,0.5), 0 ${half * 0.1}px ${half * 0.3}px rgba(0,0,0,0.08)`,
              opacity: 0.45,
              animation: `float-bubble-${b.id % 5} ${b.duration}s ease-in-out ${b.delay}s infinite`,
            }}
          />
        );
      })}
      <style>{`
        @keyframes float-bubble-0 {
          0%, 100% { transform: translate(0, 0) scale(1); }
          25% { transform: translate(35px, -50px) scale(1.04); }
          50% { transform: translate(-25px, -80px) scale(0.97); }
          75% { transform: translate(45px, -35px) scale(1.02); }
        }
        @keyframes float-bubble-1 {
          0%, 100% { transform: translate(0, 0) scale(1); }
          25% { transform: translate(-45px, 35px) scale(0.96); }
          50% { transform: translate(55px, -25px) scale(1.05); }
          75% { transform: translate(-35px, -55px) scale(0.98); }
        }
        @keyframes float-bubble-2 {
          0%, 100% { transform: translate(0, 0) scale(1); }
          25% { transform: translate(25px, 55px) scale(1.03); }
          50% { transform: translate(-45px, 35px) scale(0.95); }
          75% { transform: translate(15px, -45px) scale(1.01); }
        }
        @keyframes float-bubble-3 {
          0%, 100% { transform: translate(0, 0) scale(1); }
          25% { transform: translate(-55px, -25px) scale(1.06); }
          50% { transform: translate(35px, 55px) scale(0.94); }
          75% { transform: translate(-25px, 25px) scale(1.02); }
        }
        @keyframes float-bubble-4 {
          0%, 100% { transform: translate(0, 0) scale(1); }
          25% { transform: translate(40px, 40px) scale(0.97); }
          50% { transform: translate(-30px, -60px) scale(1.04); }
          75% { transform: translate(50px, -20px) scale(0.99); }
        }
      `}</style>
    </div>
  );
}
