import { describe, expect, it } from "vitest";
import type { Basket } from "./algorithm/types";
import { basketToItems, buildAddMultipleUrl } from "./ah";

describe("buildAddMultipleUrl", () => {
  it("bouwt de geverifieerde link met meerdere producten en aantallen", () => {
    const url = buildAddMultipleUrl([
      { productId: "395948", count: 2 },
      { productId: "235203", count: 1 },
    ]);

    expect(url).toBe("https://www.ah.nl/mijnlijst/add-multiple?p=395948:2&p=235203:1");
  });

  it("voegt hetzelfde product dat twee keer voorkomt samen", () => {
    const url = buildAddMultipleUrl([
      { productId: "395948", count: 1 },
      { productId: "395948", count: 2 },
    ]);

    expect(url).toBe("https://www.ah.nl/mijnlijst/add-multiple?p=395948:3");
  });

  it("weigert een product-id dat niet numeriek is", () => {
    expect(() => buildAddMultipleUrl([{ productId: "wi395948", count: 1 }])).toThrow("product-id");
  });

  it("weigert een aantal dat geen positief geheel getal is", () => {
    for (const count of [0, -1, 1.5, Number.NaN]) {
      expect(() => buildAddMultipleUrl([{ productId: "1", count }])).toThrow("aantal");
    }
  });

  it("weigert een lege lijst", () => {
    expect(() => buildAddMultipleUrl([])).toThrow("leeg");
  });
});

describe("basketToItems", () => {
  it("zet de gekozen verpakkingen van het mandje om naar productregels", () => {
    const basket: Basket = {
      lines: [
        {
          ingredientId: "spaghetti",
          need: 500,
          plan: { packs: [{ productId: "111", count: 1, size: 500, unitPrice: 0.69 }], cost: 0.69, waste: 0 },
          substituted: false,
        },
        {
          ingredientId: "rijst",
          need: 600,
          plan: { packs: [{ productId: "222", count: 2, size: 400, unitPrice: 0.45 }], cost: 0.9, waste: 200 },
          substituted: false,
        },
      ],
      cost: 1.59,
      verseWasteValue: 0,
      score: 1.59,
    };

    expect(basketToItems(basket)).toEqual([
      { productId: "111", count: 1 },
      { productId: "222", count: 2 },
    ]);
  });
});
