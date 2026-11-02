import { describe, expect, it } from "vitest";
import { siteConfig } from "./site";

describe("siteConfig", () => {
  it("heeft niets ingesteld zonder omgevingsvariabelen", () => {
    expect(siteConfig({})).toEqual({ owner: null, email: null, feedbackUrl: null, siteUrl: null });
  });

  it("leest naam, e-mailadres, feedbackformulier en site-adres", () => {
    expect(
      siteConfig({
        WEEKMENU_OWNER_NAME: " Sanne de Vries ",
        WEEKMENU_CONTACT_EMAIL: "hallo@example.nl",
        WEEKMENU_FEEDBACK_URL: "https://tally.so/r/abc",
        WEEKMENU_SITE_URL: "https://weekmenu.example.nl/",
      }),
    ).toEqual({
      owner: "Sanne de Vries",
      email: "hallo@example.nl",
      feedbackUrl: "https://tally.so/r/abc",
      siteUrl: "https://weekmenu.example.nl",
    });
  });

  it("valt op Vercel terug op het productieadres van het project", () => {
    expect(siteConfig({ VERCEL_PROJECT_PRODUCTION_URL: "weekmenu.vercel.app" }).siteUrl).toBe("https://weekmenu.vercel.app");
  });

  it("geeft het zelf ingestelde site-adres voorrang boven dat van Vercel", () => {
    expect(
      siteConfig({ WEEKMENU_SITE_URL: "https://weekmenu.nl", VERCEL_PROJECT_PRODUCTION_URL: "weekmenu.vercel.app" }).siteUrl,
    ).toBe("https://weekmenu.nl");
  });

  it("negeert lege waarden", () => {
    expect(siteConfig({ WEEKMENU_OWNER_NAME: "  ", WEEKMENU_CONTACT_EMAIL: "" }).owner).toBeNull();
    expect(siteConfig({ WEEKMENU_CONTACT_EMAIL: "" }).email).toBeNull();
  });

  it("accepteert alleen https-adressen voor het formulier en de site", () => {
    expect(siteConfig({ WEEKMENU_FEEDBACK_URL: "javascript:alert(1)" }).feedbackUrl).toBeNull();
    expect(siteConfig({ WEEKMENU_FEEDBACK_URL: "http://tally.so/r/abc" }).feedbackUrl).toBeNull();
    expect(siteConfig({ WEEKMENU_FEEDBACK_URL: "geen url" }).feedbackUrl).toBeNull();
    expect(siteConfig({ WEEKMENU_SITE_URL: "ftp://x.nl" }).siteUrl).toBeNull();
  });

  it("accepteert alleen een e-mailadres dat er als een e-mailadres uitziet", () => {
    expect(siteConfig({ WEEKMENU_CONTACT_EMAIL: "geen adres" }).email).toBeNull();
    expect(siteConfig({ WEEKMENU_CONTACT_EMAIL: "a@b.nl?subject=x&cc=y@z.nl" }).email).toBeNull();
  });
});
