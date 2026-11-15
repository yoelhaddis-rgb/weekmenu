import { describe, expect, it } from "vitest";
import { linkAttrs, siteConfig } from "./site";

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

describe("feedbackUrl met eigen opslag", () => {
  it("is het interne pad als alleen de opslag-token gezet is", () => {
    expect(siteConfig({ BLOB_READ_WRITE_TOKEN: "geheim" }).feedbackUrl).toBe("/feedback");
  });

  it("geeft een zelf ingesteld formulier voorrang", () => {
    expect(siteConfig({ BLOB_READ_WRITE_TOKEN: "geheim", WEEKMENU_FEEDBACK_URL: "https://tally.so/r/abc" }).feedbackUrl).toBe(
      "https://tally.so/r/abc",
    );
  });

  it("negeert een lege token", () => {
    expect(siteConfig({ BLOB_READ_WRITE_TOKEN: "  " }).feedbackUrl).toBeNull();
  });
});

describe("linkAttrs", () => {
  it("geeft externe links een nieuw tabblad en rel", () => {
    expect(linkAttrs("https://tally.so/r/abc")).toEqual({ href: "https://tally.so/r/abc", target: "_blank", rel: "noopener noreferrer" });
  });

  it("geeft interne paden geen target of rel", () => {
    expect(linkAttrs("/feedback")).toEqual({ href: "/feedback" });
  });

  it("zet de bronpagina in het adres van een intern pad", () => {
    expect(linkAttrs("/feedback", "/demo/kies")).toEqual({ href: "/feedback?bron=%2Fdemo%2Fkies" });
  });

  it("laat de bron bij een extern adres weg", () => {
    expect(linkAttrs("https://tally.so/r/abc", "/demo").href).toBe("https://tally.so/r/abc");
  });
});

describe("linkAttrs met misleidende paden", () => {
  it("behandelt //host en /\\host als extern", () => {
    for (const href of ["//evil.com", "/\\evil.com"]) {
      expect(linkAttrs(href)).toEqual({ href, target: "_blank", rel: "noopener noreferrer" });
    }
  });
});
