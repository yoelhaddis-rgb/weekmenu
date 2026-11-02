import { describe, expect, it } from "vitest";
import { FileStore } from "./file";
import { getStore, storeDir } from "./instance";

describe("storeDir", () => {
  it("gebruikt WEEKMENU_DATA_DIR als die is ingesteld", () => {
    expect(storeDir({ WEEKMENU_DATA_DIR: "/srv/weekmenu" }, "/app")).toBe("/srv/weekmenu");
  });

  it("valt terug op data/runtime in de projectmap", () => {
    expect(storeDir({}, "/app")).toBe("/app/data/runtime");
  });

  it("negeert een lege waarde", () => {
    expect(storeDir({ WEEKMENU_DATA_DIR: "  " }, "/app")).toBe("/app/data/runtime");
  });
});

describe("getStore", () => {
  it("geeft steeds dezelfde bestandsopslag terug", () => {
    const store = getStore();

    expect(store).toBeInstanceOf(FileStore);
    expect(getStore()).toBe(store);
  });
});
