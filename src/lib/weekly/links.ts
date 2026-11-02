/** De link naar de persoonlijke menupagina; het token is het enige geheim in de URL. */
export function menuLink(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/menu/${encodeURIComponent(token)}`;
}
