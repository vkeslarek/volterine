/** The palette: its headings by type, the search over everything a part is called by, and what a person keeps. */

import { describe, expect, it } from "vitest";

import { Catalog, type CatalogData, type ModuleSpec, type ParamSpec, type Part } from "../../src/model/Catalog";
import { PaletteView } from "../../src/model/PaletteView";
import { Shelves } from "../../src/model/Shelf";
import { WireTypes } from "../../src/model/WireTypes";
import { Bench } from "./support";

/** A catalog of made-up parts in groups of two types, one fold and one heading of its own. */
class Shop {
  public static part(id: string, group: string, more: Partial<Part> = {}): Part {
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

  it("sets a hit by a param's name apart, below every hit by a part's own names, so that Enter takes a name", () => {
    const catalog = Shop.catalog([Shop.part("Vth0 meter", "Gates")]);
    const apart = PaletteView.apart(PaletteView.search(catalog, "vth0"), undefined);
    expect(apart.joining.flatMap((group) => group.found.map((each) => each.part.id))).toEqual(["Vth0 meter"]);
    expect(apart.params.flatMap((group) => group.found)).toHaveLength(6);
    expect(PaletteView.listed(apart)[0]?.part.id).toBe("Vth0 meter");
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

  it("puts a whole word before a piece of one, and reads words and hyphens as a person writes them", () => {
    const catalog = Shop.catalog([
      Shop.part("Island", "Passive"),
      Shop.part("Gate of and", "Passive"),
      Shop.part("Op-amp", "Passive"),
      Shop.part("Sand", "Passive"),
      Shop.part("Source", "Passive", { names: ["voltage source"] }),
    ]);
    expect(found("and", catalog)).toEqual(["Gate of and", "Island", "Sand"]);
    expect(found("op amp", catalog)).toEqual(["Op-amp"]);
    expect(found("source voltage", catalog)).toEqual(["Source"]);
    expect(found("flip flop", catalog)).toEqual(["Flip-flop"]);
  });

  it("finds the tools that have their own buttons", () => {
    const tools = (search: string) => PaletteView.tools(Shop.catalog(), search).map((each) => each.title);
    expect(tools("ground")).toEqual(["Ground"]);
    expect(tools("gnd")).toEqual(["Ground"]);
    expect(tools("label")).toEqual(["Label"]);
    expect(tools("prob")).toEqual(["Probe"]);
    expect(tools("resistor")).toEqual([]);
    expect(tools("g")).toEqual([]);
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

/** The catalog as written, in the order of its groups, without the modules of Piperine. */
class Written {
  public static catalog(): Catalog {
    const files = import.meta.glob<{ parts: Part[] }>("../../../catalog/palette/*.json", {
      eager: true,
      import: "default",
    });
    const groups = import.meta.glob<{ file: string; title: string }[]>("../../../catalog/groups.json", {
      eager: true,
      import: "default",
    });
    const listed = Object.values(groups).flat();
    const parts = listed.flatMap((group) =>
      (files[`../../../catalog/palette/${group.file}.json`]?.parts ?? []).map((part) => ({
        ...part,
        group: group.title,
      })),
    );
    return new Catalog({ ...Bench.catalog().data, groups: listed.map((group) => group.title), parts });
  }
}

describe("the names a person types", () => {
  it.each([
    ["voltage source", "DC voltage"],
    ["current source", "DC current"],
    ["voltage", "DC voltage"],
    ["flip flop", "D flip-flop"],
    ["op amp", "Op-amp (ideal)"],
    ["n-channel", "NMOS"],
    ["p-channel", "PMOS"],
    ["and gate", "AND"],
    ["and", "AND"],
    ["logic gate", "Buffer"],
    ["transmission line", "Lossless line"],
    ["potentiometer", "Potentiometer"],
    ["pot", "Potentiometer"],
    ["trimmer", "Potentiometer"],
  ])("finds for %s first %s", (search, title) => {
    const [first] = PaletteView.search(Written.catalog(), search).flatMap((group) => group.found);
    expect(first?.part.title).toBe(title);
  });
});

describe("what a person types in a hurry", () => {
  const titles = (search: string): string[] =>
    PaletteView.search(Written.catalog(), search).flatMap((group) => group.found.map((each) => each.part.title));

  it.each([
    ["n channel mosfet", "NMOS"],
    ["p channel mosfet", "PMOS"],
    ["a/d", "ADC"],
    ["d/a", "DAC"],
  ])("finds for %s first %s", (search, title) => {
    expect(titles(search)[0]).toBe(title);
  });

  it("does not read two letters in the middle of a word", () => {
    // `is` is a name of the DC current; the resistors, which hold those letters inside a word, are not found.
    expect(titles("is")).toEqual(["DC current"]);
  });

  it.each([
    ["mos", "NMOS"],
    ["n mos", "NMOS"],
    ["clk", "Clock"],
    ["ff", "D flip-flop"],
    ["adc", "ADC"],
    ["dac", "DAC"],
    ["vs", "DC voltage"],
    ["tline", "Lossless line"],
  ])("finds for %s first %s", (search, title) => {
    expect(titles(search)[0]).toBe(title);
  });

  it("knows when only the names of params answer", () => {
    const shop = Shop.catalog([Shop.part("Vth0 meter", "Gates")]);
    const listed = (search: string) =>
      PaletteView.listed(PaletteView.apart(PaletteView.search(shop, search), undefined));
    expect(PaletteView.onlyParams(0, listed("threshold"))).toBe(true);
    expect(PaletteView.onlyParams(0, listed("vth0"))).toBe(false);
    expect(PaletteView.onlyParams(1, listed("threshold"))).toBe(false);
    expect(PaletteView.onlyParams(0, listed("nothing of this"))).toBe(false);
  });

  it("takes blanks alone for no search", () => {
    expect(PaletteView.isBlank("")).toBe(true);
    expect(PaletteView.isBlank("  ")).toBe(true);
    expect(PaletteView.isBlank(" a ")).toBe(false);
  });

  it("marks a hit by a param only when the arrows chose it", () => {
    const shop = Shop.catalog([Shop.part("Vth0 meter", "Gates")]);
    const listed = (search: string) =>
      PaletteView.listed(PaletteView.apart(PaletteView.search(shop, search), undefined));
    expect(PaletteView.marked(undefined, 0, listed("vth0"))).toBe(0);
    expect(PaletteView.marked(undefined, 0, listed("threshold"))).toBeUndefined();
    expect(PaletteView.marked(2, 0, listed("threshold"))).toBe(2);
    expect(PaletteView.marked(undefined, 1, [])).toBe(0);
    expect(PaletteView.key("ArrowDown", undefined, 3)).toEqual({ kind: "mark", marked: 0 });
    expect(PaletteView.key("ArrowUp", undefined, 3)).toEqual({ kind: "mark", marked: 0 });
  });
});
