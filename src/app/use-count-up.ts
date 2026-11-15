"use client";

import { useEffect, useRef, useState } from "react";
import { MOTION, prefersReducedMotion, tween } from "@/lib/motion";

/**
 * Een getal dat rustig naar zijn nieuwe waarde oploopt. Bij verminderde beweging, zonder vorige waarde of zonder
 * requestAnimationFrame springt het meteen naar de eindstand. `null` (nog geen waarde) geeft `null`.
 */
export function useCountUp(target: number | null): number | null {
  const [shown, setShown] = useState<number | null>(target);
  const current = useRef<number | null>(target);

  useEffect(() => {
    if (target === null || current.current === null || typeof requestAnimationFrame === "undefined" || prefersReducedMotion(window)) {
      current.current = target;
      setShown(target);
      return;
    }
    const from = current.current;
    if (from === target) return;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = (now - start) / MOTION.countMs;
      const value = t >= 1 ? target : tween(from, target, t);
      current.current = value;
      setShown(value);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return shown;
}
