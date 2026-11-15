"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { routeWaiter } from "./use-photo-transition";

/** Staat in de root layout en blijft bij navigatie bestaan; meldt elke routewissel aan wie op de nieuwe pagina wacht. */
export function RouteChangeNotifier() {
  const pathname = usePathname();
  useEffect(() => {
    routeWaiter.settle();
  }, [pathname]);
  return null;
}
