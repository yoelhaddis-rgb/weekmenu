"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatEuro } from "@/lib/format";
import { MOTION, prefersReducedMotion, tween } from "@/lib/motion";

/**
 * Een bedrag dat oploopt van € 0 naar de waarde zodra het in beeld komt. De server toont meteen het eindbedrag; staat het
 * blok bij het laden al in beeld, of vraagt de bezoeker verminderde beweging, dan blijft dat zo.
 */
export function CountUpEuro({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);
  const armed = useRef(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion(window) || typeof IntersectionObserver === "undefined") return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    armed.current = true;
    setShown(0);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || !armed.current || value === 0) return;
    let frame = 0;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const t = (now - start) / MOTION.countMs;
        setShown(t >= 1 ? value : tween(0, value, t));
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return (
    <span ref={ref} className="tabular-nums">
      <span className="sr-only">{formatEuro(value)}</span>
      <span aria-hidden="true">{formatEuro(shown)}</span>
    </span>
  );
}
