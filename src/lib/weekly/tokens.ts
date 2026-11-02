import { createHash, randomBytes } from "node:crypto";

/** Maakt een onraadbaar token (256 bit, URL-veilig) en de hash die we opslaan in plaats van het token. */
export function createToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isValidTokenFormat(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}
