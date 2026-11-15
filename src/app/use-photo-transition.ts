"use client";

import { useRouter } from "next/navigation";
import { useCallback, type MouseEvent } from "react";
import { prefersReducedMotion } from "@/lib/motion";
import { createRouteWaiter } from "@/lib/route-waiter";

const NAME = "recipe-photo";
const MAX_WAIT_MS = 900;
const DECODE_WAIT_MS = 600;

/** Op moduleniveau: de picker verdwijnt bij de navigatie, dus de wachtrij moet daarbuiten leven (opgelost door RouteChangeNotifier). */
export const routeWaiter = createRouteWaiter(MAX_WAIT_MS);

type StartViewTransition = (update: () => Promise<void>) => { finished: Promise<unknown> };

/**
 * Klik-handler voor kaartlinks: de foto op de kaart groeit uit tot de foto op de receptpagina (View Transitions API).
 * Zonder ondersteuning, met verminderde beweging, of bij een klik met een toets of niet-linkermuisknop doen we niets en
 * navigeert de link gewoon. De receptfoto draagt zelf de naam "recipe-photo" (zie RecipePhoto, transitionName).
 */
export function usePhotoTransition() {
  const router = useRouter();
  return useCallback(
    (event: MouseEvent<HTMLAnchorElement>, href: string) => {
      const start = (document as unknown as { startViewTransition?: StartViewTransition }).startViewTransition;
      if (!start || prefersReducedMotion(window)) return;
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const photo = event.currentTarget.querySelector<HTMLElement>("[data-recipe-photo]");
      if (!photo) return;
      event.preventDefault();
      photo.style.viewTransitionName = NAME;
      const transition = start.call(document, async () => {
        const arrived = routeWaiter.wait();
        router.push(href);
        await arrived;
        // Wacht kort tot de grote foto getekend kan worden, anders morpht de kaart naar een leeg vlak.
        const img = document.querySelector<HTMLImageElement>("[data-recipe-photo] img");
        if (img && !img.complete) {
          await Promise.race([img.decode().catch(() => undefined), new Promise((r) => setTimeout(r, DECODE_WAIT_MS))]);
        }
      });
      transition.finished.finally(() => {
        photo.style.viewTransitionName = "";
      });
    },
    [router],
  );
}
