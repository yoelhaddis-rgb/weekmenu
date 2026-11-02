import { describe, expect, it } from "vitest";
import { createToken, hashToken, isValidTokenFormat } from "./tokens";

describe("tokens", () => {
  it("maakt een URL-veilig token van 43 tekens en een hash van 64 hex-tekens", () => {
    const { token, hash } = createToken();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("maakt elke keer een ander token", () => {
    const tokens = new Set(Array.from({ length: 50 }, () => createToken().token));

    expect(tokens.size).toBe(50);
  });

  it("geeft voor hetzelfde token steeds dezelfde hash, en bewaart het token zelf niet in de hash", () => {
    const { token, hash } = createToken();

    expect(hashToken(token)).toBe(hash);
    expect(hash).not.toContain(token);
    expect(hashToken(`${token}x`)).not.toBe(hash);
  });

  it("herkent alleen tokens met het juiste formaat", () => {
    expect(isValidTokenFormat(createToken().token)).toBe(true);
    for (const bad of ["", "abc", "a".repeat(43) + "!", "a".repeat(44), " ".repeat(43)]) {
      expect(isValidTokenFormat(bad), JSON.stringify(bad)).toBe(false);
    }
  });
});
