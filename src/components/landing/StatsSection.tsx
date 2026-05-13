const stats = [
  { value: "99.7%", label: "Uptime SLA", color: "text-primary" },
  { value: "< 8s", label: "Avg Wait Time", color: "text-success" },
  { value: "4.8/5", label: "Agent Satisfaction", color: "text-secondary" },
  { value: "12M+", label: "Interactions Routed", color: "text-highlight" },
];

export default function StatsSection() {
  return (
    <section className="py-20 px-6 bg-foreground">
      <div className="container mx-auto">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
          {stats.map((s, i) => (
            <div key={s.label} className="scroll-reveal text-center" style={{ transitionDelay: `${i * 100}ms` }}>
              <div className={`font-display text-4xl md:text-5xl font-bold ${s.color}`}>{s.value}</div>
              <div className="text-sm text-white/60 mt-2">{s.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
