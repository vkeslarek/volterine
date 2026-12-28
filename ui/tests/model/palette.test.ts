/** The palette: its headings by type, the search over everything a part is called by, and what a person keeps. */

import { describe, expect, it } from "vitest";

import { Catalog, type CatalogData, type ModuleSpec, type ParamSpec, type Part } from "../../src/model/Catalog";
import { PaletteView } from "../../src/model/PaletteView";
import { Shelves } from "../../src/model/Shelf";
import { WireTypes } from "../../src/model/WireTypes";
import { Bench } from "./support";

/** A catalog of made-up parts in groups of two types, one fold and one heading of its own. */
class Shop {
  private static part(id: string, group: string, more: Partial<Part> = {}): Part {
    return { ...Bench.part("two"), id, group, title: id, letter: "Z", models: [id], ...more };
  }

  private static module(name: string, nature: string, params: [string, string][] = []): ModuleSpec {
    return {
      name,
      ports: [{ name: "p", nature, gives: false }],
      params: params.map(([param, title]) => Shop.param(param, title)),
    };
  }

  public static param(name: string, title: string): ParamSpec {
    return {
      name,
      title,
      unit: "",
      kind: "real",
      writtenType: "f64",
      default: undefined,
      condition: undefined,
      description: "",
      required: false,
      variants: [],
    };
  }

  public static catalog(more: readonly Part[] = []): Catalog {
    const bench = Bench.catalog().data;
    const [electrical] = bench.wireTypes.list;
    if (electrical === undefined) {
      throw new Error("no type");
    }
    const logic = { ...electrical, id: "logic", title: "Logic", natures: ["Level"], joins: ["logic"] };
    const parts = [
      Shop.part("Resistor", "Passive", { letter: "R" }),
      Shop.part("Capacitor", "Passive", { letter: "C", names: ["condenser"] }),
      Shop.part("Bipolar one", "Bipolar", { letter: "Q", names: ["transistor"] }),
      Shop.part("Field one", "Field", { letter: "M" }),
      Shop.part("Flip-flop", "Gates"),
      Shop.part("Bridge", "Bridges"),
      ...more,
    ];
    const data: CatalogData = {
      ...bench,
      groups: ["Passive", "Bipolar", "Field", "Gates", "Bridges", "Empty", "More"],
      folds: { Bipolar: "Transistors", Field: "Transistors" },
      headings: { Bridges: { title: "Converters", sign: "x" } },
      parts,
      modules: Object.fromEntries(
        parts.map((part) => [
          part.id,
          Shop.module(part.id, part.group === "Gates" ? "Level" : "Pin", [["vth0", "Threshold voltage"]]),
        ]),
      ),
      wireTypes: new WireTypes("electrical", [electrical, logic]),
    };
    return new Catalog(data);
  }
}

describe("the palette", () => {
  it("puts each group under the type of its terminals, folds those of one fold and keeps its own heading (TW-31)", () => {
    const shown = PaletteView.sections(Shop.catalog()).map((section) => [
      section.title,
      section.folds.map((fold) => [fold.name, fold.folded, fold.groups.map((group) => group.name)]),
    ]);
    expect(shown).toEqual([
      [
        "Electrical",
        [
          ["Passive", false, ["Passive"]],
          ["Transistors", true, ["Bipolar", "Field"]],
        ],
      ],
      ["Logic", [["Gates", false, ["Gates"]]]],
      ["Converters", [["Bridges", false, ["Bridges"]]]],
    ]);
  });

  const found = (search: string, catalog = Shop.catalog()) =>
    PaletteView.search(catalog, search).flatMap((group) => group.found.map((each) => each.part.id));

  it("finds a part by title, other name, letter, a param's title and the simulator's name (TW-33)", () => {
    expect(found("resis")).toEqual(["Resistor"]);
    expect(found("condens")).toEqual(["Capacitor"]);
    expect(found("transistor")).toEqual(["Bipolar one"]);
    expect(found("flip")).toEqual(["Flip-flop"]);
    expect(found("q")).toEqual(["Bipolar one"]);
    expect(found("threshold")).toHaveLength(6);
    expect(found("vth0")).toHaveLength(6);
    expect(found("th")).toEqual([]);
    expect(PaletteView.search(Shop.catalog(), "vth0")[0]?.found[0]?.why).toBe("vth0");
    expect(found("nothing of this")).toEqual([]);
  });

  it("lists the best first, its group first, for Enter to take", () => {
    const catalog = Shop.catalog([
      { ...Bench.part("two"), id: "Old resistor", group: "Bipolar", title: "Old resistor", models: [] },
    ]);
    expect(found("resist", catalog)).toEqual(["Resistor", "Old resistor"]);
  });

  it("answers at once with two hundred parts of a hundred params", () => {
    const params = Array.from({ length: 100 }, (_, each): [string, string] => [
      `p${String(each)}`,
      `Param ${String(each)}`,
    ]);
    const more = Array.from({ length: 200 }, (_, each) => ({
      ...Bench.part("two"),
      id: `part ${String(each)}`,
      group: "More",
      title: `part ${String(each)}`,
      models: ["Many"],
    }));
    const base = Shop.catalog(more);
    const catalog = new Catalog({
      ...base.data,
      modules: {
        ...base.data.modules,
        Many: { name: "Many", ports: [], params: params.map(([name, title]) => Shop.param(name, title)) },
      },
    });
    PaletteView.search(catalog, "warm");
    const start = performance.now();
    for (const search of ["par", "param 9", "p99", "nothing"]) {
      PaletteView.search(catalog, search);
    }
    expect((performance.now() - start) / 4).toBeLessThan(16);
  });

  it("marks another part by the arrows, takes by Enter and leaves by Escape", () => {
    expect(PaletteView.key("ArrowDown", 0, 3)).toEqual({ kind: "mark", marked: 1 });
    expect(PaletteView.key("ArrowDown", 2, 3)).toEqual({ kind: "mark", marked: 2 });
    expect(PaletteView.key("ArrowUp", 0, 3)).toEqual({ kind: "mark", marked: 0 });
    expect(PaletteView.key("Enter", 1, 3)).toEqual({ kind: "take" });
    expect(PaletteView.key("Escape", 1, 3)).toEqual({ kind: "leave" });
    expect(PaletteView.key("a", 1, 3)).toBeUndefined();
  });
});

describe("what a person keeps at hand (TW-34)", () => {
  it("stars and unstars, and keeps the eight last placed, the latest first", () => {
    let shelf = Shelves.starred(Shelves.empty(), "a");
    expect(Shelves.starred(shelf, "a").starred).toEqual([]);
    for (const part of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "2"]) {
      shelf = Shelves.placed(shelf, part);
    }
    expect(shelf.recent).toEqual(["2", "9", "8", "7", "6", "5", "4", "3"]);
    expect(Shelves.rows(shelf).map((row) => row.title)).toEqual(["Favourites", "Last placed"]);
    expect(Shelves.rows(Shelves.empty())).toEqual([]);
  });

  it("reads back what it wrote, and an empty shelf from anything else", () => {
    const shelf = Shelves.placed(Shelves.starred(Shelves.empty(), "a"), "b");
    expect(Shelves.read(Shelves.written(shelf))).toEqual(shelf);
    for (const text of [null, "", "{}", "[1]", '{"starred": [1], "recent": []}']) {
      expect(Shelves.read(text)).toEqual(Shelves.empty());
    }
  });
});
