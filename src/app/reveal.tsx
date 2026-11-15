"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { prefersReducedMotion } from "@/lib/motion";

/**
 * Laat een blok rustig oprijzen als het in beeld komt. De inhoud staat op de server gewoon zichtbaar: pas na de hydratie
 * zetten we blokken die onder de vouw staan op "wacht" (opacity 0 + 16 px lager), en een IntersectionObserver haalt dat
 * weer weg. Faalt JavaScript, of vraagt de bezoeker verminderde beweging, dan blijft alles zichtbaar.
 */
export function Reveal({ children, className = "", index = 0 }: { children: ReactNode; className?: string; index?: number }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion(window) || typeof IntersectionObserver === "undefined") return;
    if (el.getBoundingClientRect().top < window.innerHeight) return; // al in beeld: niet verstoppen
    el.classList.add("reveal-pending");
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.classList.remove("reveal-pending");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`reveal ${className}`} style={{ "--i": index } as CSSProperties}>
      {children}
    </div>
  );
}
