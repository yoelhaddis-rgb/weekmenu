import { describe, expect, it } from "vitest";
import { menuLink } from "./links";
import { createToken } from "./tokens";

describe("menuLink", () => {
  it("bouwt de link naar de menupagina met het token", () => {
    const { token } = createToken();

    expect(menuLink("https://weekmenu.example", token)).toBe(`https://weekmenu.example/menu/${token}`);
  });

  it("negeert een slash aan het eind van de basis-URL", () => {
    expect(menuLink("https://weekmenu.example/", "abc")).toBe("https://weekmenu.example/menu/abc");
  });

  it("codeert tekens die niet in een pad horen", () => {
    expect(menuLink("https://x.nl", "a/b c")).toBe("https://x.nl/menu/a%2Fb%20c");
  });
});
