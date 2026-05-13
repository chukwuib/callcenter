import hero1 from "@/assets/hero-1.jpeg";
import hero2 from "@/assets/hero-2.png";
import hero3 from "@/assets/hero-3.png";
import hero4 from "@/assets/hero-4.jpeg";
import hero5 from "@/assets/hero-5.jpeg";
import hero6 from "@/assets/hero-6.jpeg";
import hero7 from "@/assets/hero-7.png";
import hero8 from "@/assets/hero-8.png";

const images = [hero1, hero2, hero3, hero4, hero5, hero6, hero7, hero8];

export default function ImageStripSection() {
  const doubled = [...images, ...images];

  return (
    <section className="py-16 overflow-hidden bg-muted/30">
      <div className="text-center mb-10 px-6">
        <h2 className="scroll-reveal text-balance">Our People, Our Pulse</h2>
        <p className="scroll-reveal text-muted-foreground mt-3 max-w-md mx-auto" style={{ transitionDelay: "100ms" }}>
          The energy behind every interaction
        </p>
      </div>
      <div className="flex image-strip-animate w-max gap-4">
        {doubled.map((src, i) => (
          <div
            key={i}
            className="flex-shrink-0 w-72 h-48 rounded-xl overflow-hidden shadow-md hover:shadow-lg transition-shadow duration-200"
          >
            <img src={src} alt={`Team member ${(i % images.length) + 1}`} className="w-full h-full object-cover" loading="lazy" />
          </div>
        ))}
      </div>
    </section>
  );
}
