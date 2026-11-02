import { describe, expect, it } from "vitest";
import { buildReview } from "./review";
import type { Combo } from "./select";
import type { BasketLine } from "./types";

const line = (ingredientId: string, substituted = false): BasketLine => ({
  ingredientId,
  need: 100,
  plan: { packs: [], cost: 1, waste: 0 },
  substituted,
});

const combo = (over: Partial<Combo> = {}, lines: BasketLine[] = []): Combo => ({
  recipeIds: ["a", "b", "c"],
  basket: { lines, cost: 0, verseWasteValue: 0, score: 0 },
  remainingNeeds: {},
  coverage: [],
  ...over,
});

describe("buildReview", () => {
  it("geeft een lege lijst als er geen twijfelgevallen zijn", () => {
    expect(buildReview(combo({}, [line("rijst")]))).toEqual([]);
  });

  it("neemt een substitutie op in de review", () => {
    const review = buildReview(combo({}, [line("mozzarella", true), line("rijst")]));

    expect(review).toEqual([{ type: "substitutie", ingredientId: "mozzarella" }]);
  });

  it("neemt een pantry-aanname niet op onder de drempel", () => {
    const review = buildReview(
      combo({ coverage: [{ ingredientId: "olie", covered: 20, elapsedFraction: 0.49 }] }),
    );

    expect(review).toEqual([]);
  });

  it("neemt een pantry-aanname op vanaf precies de helft van de cooldown", () => {
    const review = buildReview(
      combo({ coverage: [{ ingredientId: "boter", covered: 20, elapsedFraction: 7 / 14 }] }),
    );

    expect(review).toEqual([{ type: "voorraad", ingredientId: "boter", elapsedFraction: 0.5 }]);
  });

  it("combineert substituties en pantry-aannames", () => {
    const review = buildReview(
      combo(
        { coverage: [{ ingredientId: "olie", covered: 20, elapsedFraction: 0.8 }] },
        [line("mozzarella", true)],
      ),
    );

    expect(review).toHaveLength(2);
  });
});
