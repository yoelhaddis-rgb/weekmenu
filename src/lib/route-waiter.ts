/**
 * Wachtrij voor "de nieuwe pagina is er": wie wacht (bijvoorbeeld een View Transition die de nieuwe pagina nodig heeft)
 * wordt opgelost zodra settle() wordt aangeroepen (bij een routewissel), en anders na de time-out. De timer wordt bij
 * oplossen opgeruimd. Pure logica, zonder React, zodat hij los te testen is.
 */
export function createRouteWaiter(timeoutMs: number) {
  const pending = new Set<() => void>();
  return {
    wait(): Promise<void> {
      return new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          pending.delete(finish);
          resolve();
        };
        const timer = setTimeout(finish, timeoutMs);
        pending.add(finish);
      });
    },
    settle(): void {
      [...pending].forEach((finish) => finish());
    },
    get size(): number {
      return pending.size;
    },
  };
}

/** Waar de focus heen gaat als de sheet sluit: naar de balkknop, of (is die uitgeschakeld omdat niets meer gekozen is) naar het raster. */
export function sheetCloseFocusTarget(pickedCount: number): "bar" | "grid" {
  return pickedCount > 0 ? "bar" : "grid";
}
