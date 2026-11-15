import { describe, expect, it } from "vitest";
import { feedbackErrorMessage } from "./feedback-messages";

describe("feedbackErrorMessage", () => {
  it("kent de bekende codes", () => {
    expect(feedbackErrorMessage("leeg")).toMatch(/niets ingevuld/);
    expect(feedbackErrorMessage("te-vaak")).toMatch(/10 minuten/);
  });

  it("valt voor onbekende codes en prototype-namen terug op de algemene fout", () => {
    const algemeen = feedbackErrorMessage("fout");
    for (const code of ["onzin", "constructor", "__proto__", "toString", "hasOwnProperty"]) {
      expect(feedbackErrorMessage(code)).toBe(algemeen);
    }
  });
});
