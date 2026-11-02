const RESERVED = new Set(["__proto__", "constructor", "prototype"]);

/** Id's komen in opslagsleutels terecht: alleen korte, gewone tekens en geen namen uit het prototype. */
export function assertSafeId(id: string): void {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id) || RESERVED.has(id)) {
    throw new Error(`ongeldig id "${id.slice(0, 40)}"`);
  }
}
