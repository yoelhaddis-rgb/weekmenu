export interface Header {
  key: string;
  value: string;
}

/** Voor de tokenpagina's: het token staat in de URL, dus niet lekken, cachen of laten indexeren. */
export function menuRouteHeaders(): Header[] {
  return [
    { key: "Referrer-Policy", value: "no-referrer" },
    { key: "Cache-Control", value: "no-store, max-age=0" },
    { key: "X-Robots-Tag", value: "noindex, nofollow" },
  ];
}

/** Voor alle pagina's. */
export function globalHeaders(): Header[] {
  return [
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
  ];
}
