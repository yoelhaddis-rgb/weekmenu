import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ALLERGY_NOTICE, allergyNotice } from "./allergy";

describe("allergiemelding", () => {
  it("zegt dat we niet op allergenen filteren en verwijst naar het etiket", () => {
    expect(ALLERGY_NOTICE).toMatch(/niet op allergenen/i);
    expect(ALLERGY_NOTICE).toMatch(/etiket/i);
  });

  it("maakt geen vrij-van-claim", () => {
    expect(ALLERGY_NOTICE).not.toMatch(/allergeenvrij|glutenvrij|lactosevrij|notenvrij|veilig voor/i);
  });

  it("toont de vraag als link naar het feedbackformulier als dat er is", () => {
    const notice = allergyNotice("https://tally.so/r/abc");
    expect(notice.question).toMatch(/welke allergie of eis zou een filter je helpen/i);
    // Geen vraag naar je eigen gezondheid (AVG art. 9): zie FBB-61-review.
    expect(notice.question).not.toMatch(/heb jij/i);
    expect(notice.href).toBe("https://tally.so/r/abc");
  });

  it("geeft geen link zonder feedbackformulier (geen dode link)", () => {
    expect(allergyNotice(null).href).toBeNull();
  });

  it.each(["demo/page.tsx", "demo/kies/page.tsx", "demo/mandje/page.tsx", "demo/recept/[id]/page.tsx"])(
    "staat op %s",
    (page) => {
      const source = readFileSync(join(__dirname, "..", "app", page), "utf8");
      expect(source).toMatch(/<AllergyNotice\b[^>]*feedbackUrl=\{feedbackUrl\}/);
    },
  );
});
