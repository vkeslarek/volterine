/** A wire in hand: what it joins, the converter offered where it cannot, and a part taken for its end. */

import { describe, expect, it } from "vitest";

import type { Backend } from "../../src/model/Backend";
import { Catalog, type CatalogData, type ModuleSpec, type Part, type PortSpec } from "../../src/model/Catalog";
import { Connectivity } from "../../src/model/Connectivity";
import { DesignReader } from "../../src/model/Design";
import { Geometry, type Point } from "../../src/model/Geometry";
import { Keys } from "../../src/model/Keys";
import { PaletteView } from "../../src/model/PaletteView";
import { TOOLS } from "../../src/model/Tool";
import { Lighting } from "../../src/model/Lighting";
import { Offers } from "../../src/model/Offered";
import { Reachable } from "../../src/model/Reachable";
import { Sheet } from "../../src/model/Sheet";
import { Studio } from "../../src/model/Studio";
import { States } from "../../src/model/State";
import { Tying } from "../../src/model/Tying";
import { Viewport } from "../../src/model/Viewport";
import { WireTypes, type Converters, type WireType } from "../../src/model/WireTypes";
import { Bench } from "./support";

/** Three made types: one without direction, one with one output to a net and converters, and one with neither. */
class Made {
  private static type(
    id: string,
    rank: number,
    drivers: "any" | "one",
    nature: string,
    converters: Readonly<Record<string, Converters>> = {},
  ): WireType {
    return {
      id,
      title: id,
      natures: [nature],
      rank,
      joins: [id],
      drivers,
      terminal: "circle",
      line: `wire-${id}`,
      linePercent: 100,
      terminalPixels: 0,
      label: "accent",
      probe: { letter: "X", token: "ana", unit: "", current: drivers === "any" },
      constant: undefined,
      converters,
    };
  }

  private static part(id: string, letter: string, ports: string[]): Part {
    return {
      ...Bench.part("two"),
      id,
      title: id,
      letter,
      symbol: ports.length === 2 ? "two" : "one",
      models: [id],
      ports,
      starts: {},
      common: [],
    };
  }

  private static module(name: string, ports: [string, string, boolean][]): ModuleSpec {
    return { name, params: [], ports: ports.map(([port, nature, gives]): PortSpec => ({ name: port, nature, gives })) };
  }

  public static catalog(): Catalog {
    const modules: [string, string, [string, string, boolean][]][] = [
      [
        "wire",
        "R",
        [
          ["p", "Pin", false],
          ["n", "Pin", false],
        ],
      ],
      ["source", "H", [["q", "Level", true]]],
      ["sink", "K", [["d", "Level", false]]],
      [
        "out",
        "O",
        [
          ["d", "Level", false],
          ["y", "Pin", false],
        ],
      ],
      [
        "out-other",
        "P",
        [
          ["d", "Level", false],
          ["y", "Pin", false],
        ],
      ],
      [
        "in",
        "I",
        [
          ["a", "Pin", false],
          ["d", "Level", true],
        ],
      ],
      ["alien", "A", [["x", "Alien", false]]],
    ];
    const shape = (pins: [number, number][]) => ({
      pins,
      bounds: [-3, -1, 3, 1] as const,
      draw: [],
      repeat: undefined,
    });
    const data: CatalogData = {
      ...Bench.catalog().data,
      parts: modules.map(([name, letter, ports]) =>
        Made.part(
          name,
          letter,
          ports.map(([port]) => port),
        ),
      ),
      symbols: {
        one: shape([[3, 0]]),
        two: shape([
          [-3, 0],
          [3, 0],
        ]),
        ground: shape([[0, 0]]),
      },
      modules: Object.fromEntries(modules.map(([name, , ports]) => [name, Made.module(name, ports)])),
      wireTypes: new WireTypes("plain", [
        Made.type("plain", 2, "any", "Pin"),
        Made.type("made", 0, "one", "Level", { plain: { from: ["out", "out-other"], to: ["in"] } }),
        Made.type("alien", 1, "one", "Alien"),
      ]),
    };
    return new Catalog(data);
  }

  public static laid(...parts: [string, number, number][]): Sheet {
    const catalog = Made.catalog();
    return parts.reduce(
      (sheet, [id, x, y]) => {
        const part = catalog.part(id);
        const edited = part === undefined ? undefined : sheet.place(part, [x, y], { turn: 0, mirror: false });
        if (edited === undefined) {
          throw new Error(`no ${id} is laid`);
        }
        return new Sheet(edited.design, catalog);
      },
      new Sheet(DesignReader.empty(), catalog),
    );
  }

  /** The nets of two terminals or more, each as its ids. */
  public static nets(sheet: Sheet): string[] {
    const nets = Connectivity.of(sheet);
    const found = new Set([...nets.terminalNets().values()]);
    return [...found]
      .map((net) => nets.terminalsOf(net).sort().join(" "))
      .filter((ids) => ids.includes(" "))
      .sort();
  }

  public static at(sheet: Sheet, id: string): Point {
    const found = sheet.terminals().find((terminal) => terminal.id === id);
    if (found === undefined) {
      throw new Error(`no terminal ${id}`);
    }
    return found.at;
  }
}

/** A studio over one tab holding a sheet. */
class Hand {
  public readonly studio: Studio;

  public constructor(sheet: Sheet) {
    this.studio = new Studio(Hand.backend());
    const tab = States.tab("p", sheet.design, new Viewport());
    this.studio.store.set({ catalog: sheet.catalog, tabs: [tab], active: "p" });
  }

  /** A core that is never asked. */
  private static backend(): Backend {
    const asked = (): Promise<never> => Promise.reject(new Error("no core"));
    return { call: asked, bytes: asked, chooseFolder: undefined, guardClosing: () => () => undefined };
  }

  public press(world: Point): void {
    const viewport = this.studio.store.tab()?.viewport ?? new Viewport();
    const screen = viewport.screen(world);
    this.studio.pointing.down({ screen, button: 0, control: false, shift: false });
    this.studio.pointing.up(screen);
  }

  public key(key: string): boolean {
    return this.studio.keyboard.press({ key, control: false, shift: false });
  }

  public get sheet(): Sheet {
    const sheet = this.studio.store.sheet();
    if (sheet === undefined) {
      throw new Error("no sheet");
    }
    return sheet;
  }
}

describe("what a wire in hand may end on", () => {
  const sheet = Made.laid(["source", 0, 0], ["wire", 30, 0], ["sink", 30, 10], ["source", 30, 20], ["alien", 30, 30]);
  const verdict = (from: string, to: string) => new Reachable(sheet, Made.at(sheet, from)).at(Made.at(sheet, to));

  it("joins its own type, takes a converter across types, and marks a second output as the checks do (TW-06)", () => {
    expect(verdict("H1.q", "K1.d")).toEqual({ kind: "joins" });
    expect(verdict("R1.p", "R1.n")).toEqual({ kind: "joins" });
    // Two outputs are joined and then flagged by the checks: nothing says it cannot be done.
    expect(verdict("H1.q", "H2.q")).toEqual({ kind: "flagged" });
    expect(verdict("H1.q", "A1.x")).toEqual({ kind: "never" });
  });

  it("offers the converters by the way the value goes, from either end (TW-07)", () => {
    expect(verdict("H1.q", "R1.p")).toEqual({ kind: "converts", choices: ["out", "out-other"] });
    expect(verdict("R1.p", "H1.q")).toEqual({ kind: "converts", choices: ["out", "out-other"] });
    expect(verdict("R1.p", "K1.d")).toEqual({ kind: "converts", choices: ["in"] });
    expect(verdict("K1.d", "R1.p")).toEqual({ kind: "converts", choices: ["in"] });
  });

  it("lights every terminal and wire by what ending there does", () => {
    const lit = Lighting.of(sheet, Made.at(sheet, "H1.q"));
    const kinds = Object.fromEntries(lit.terminals.map((each) => [each.id, each.kind]));
    expect(kinds).toEqual({
      "R1.p": "converts",
      "R1.n": "converts",
      "K1.d": "joins",
      "H2.q": "flagged",
      "A1.x": "never",
    });
  });

  it("offers nothing to a net of a ground", () => {
    const grounded = new Sheet(sheet.grounded(Made.at(sheet, "R1.n")).design, sheet.catalog);
    expect(new Reachable(grounded, Made.at(grounded, "H1.q")).at(Made.at(grounded, "R1.n"))).toEqual({ kind: "never" });
  });
});

describe("the converter on the spot", () => {
  const two = () => Made.laid(["source", 0, 0], ["wire", 24, 0]);

  /** A wire clicked from the source to the plain part. */
  const offered = (): Hand => {
    const hand = new Hand(two());
    hand.press(Made.at(hand.sheet, "H1.q"));
    hand.press(Made.at(hand.sheet, "R1.p"));
    return hand;
  };

  it("shows a ghost and changes nothing until it is taken (TW-07)", () => {
    const hand = offered();
    const { tool } = hand.studio.store.get();
    expect(tool.kind === "wire" && tool.offer !== undefined).toBe(true);
    expect(hand.sheet.design.components).toHaveLength(2);
    expect(hand.sheet.design.wires).toEqual([]);
  });

  it("is placed by Enter with both sides joined, is an ordinary part, and one Undo takes all (TW-07, TW-24)", () => {
    const hand = offered();
    expect(hand.key("Enter")).toBe(true);
    expect(Made.nets(hand.sheet)).toEqual(["H1.q O1.d", "O1.y R1.p"]);
    expect(hand.studio.store.tab()?.selection).toHaveProperty("size", 1);
    hand.studio.editing.undo();
    expect(hand.sheet.design.components).toHaveLength(2);
    expect(hand.sheet.design.wires).toEqual([]);
  });

  it("is placed by a click too", () => {
    const hand = offered();
    hand.press([50, 50]);
    expect(hand.sheet.design.components).toHaveLength(3);
  });

  it("goes to the next converter on Tab and back to the wire on Escape", () => {
    const hand = offered();
    expect(hand.key("Tab")).toBe(true);
    hand.key("Enter");
    expect(hand.sheet.design.components.map((each) => each.part)).toContain("out-other");

    const back = offered();
    back.key("Escape");
    const { tool } = back.studio.store.get();
    expect(tool.kind === "wire" && tool.from !== undefined && tool.offer === undefined).toBe(true);
    expect(back.sheet.design.components).toHaveLength(2);
    expect(back.key("Enter")).toBe(false);
  });

  it("stands clear of parts and wires near the end, and keeps the other nets (TW-43)", () => {
    const crowded = Made.laid(["source", 0, 0], ["wire", 24, 0], ["wire", 14, 0], ["wire", 17, 4]);
    const offer = Offers.at(crowded, Made.at(crowded, "H1.q"), Made.at(crowded, "R1.p"));
    const converted = offer === undefined ? undefined : Offers.current(offer);
    if (converted === undefined) {
      throw new Error("no converter found room");
    }
    const box = crowded.catalog.bounds(converted.component);
    for (const other of crowded.design.components) {
      const [left, top, right, bottom] = crowded.catalog.bounds(other);
      expect(box[0] >= right || left >= box[2] || box[1] >= bottom || top >= box[3]).toBe(true);
    }
    const after = new Sheet(converted.design, crowded.catalog);
    expect(Made.nets(after)).toEqual([`H1.q ${converted.component.name}.d`, `${converted.component.name}.y R1.p`]);
  });

  it("is offered where the wire ends on a wire, joined onto it", () => {
    const sheet = Made.laid(["source", 0, 0], ["wire", 24, 8], ["wire", 36, 8]);
    const hand = new Hand(new Sheet(sheet.wired([[27, 8, 33, 8]]), sheet.catalog));
    hand.press(Made.at(hand.sheet, "H1.q"));
    hand.press([30, 8]);
    expect(hand.key("Enter")).toBe(true);
    const placed = hand.sheet.design.components.find((each) => each.part === "out")?.name ?? "";
    expect(Made.nets(hand.sheet)).toEqual([`H1.q ${placed}.d`, `${placed}.y R1.n R2.p`]);
  });

  it("offers a repeated port its first terminal", () => {
    const sheet = Made.laid(["source", 0, 0]);
    const part = { ...Bench.part("two"), models: ["sink"], ports: ["d"], repeats: undefined };
    const repeated = { ...part, repeats: { array: "d", param: "n", title: "N", least: 2, most: 4 } };
    expect(new Reachable(sheet, Made.at(sheet, "H1.q")).ports(repeated)).toEqual(["d[0]"]);
  });

  it("is a drag from a terminal as well", () => {
    const hand = new Hand(two());
    const viewport = hand.studio.store.tab()?.viewport ?? new Viewport();
    const from = viewport.screen(Made.at(hand.sheet, "H1.q"));
    const to = viewport.screen(Made.at(hand.sheet, "R1.p"));
    hand.studio.pointing.down({ screen: from, button: 0, control: false, shift: false });
    hand.studio.pointing.move(to);
    hand.studio.pointing.up(to);
    const { tool } = hand.studio.store.get();
    expect(tool.kind === "wire" && tool.offer !== undefined).toBe(true);
  });
});

describe("a part taken while a wire is in hand", () => {
  it("lies with the terminal that fits on the pointer, facing the wire, and ends it (TW-35)", () => {
    const sheet = Made.laid(["source", 0, 0]);
    const from = Made.at(sheet, "H1.q");
    const reachable = new Reachable(sheet, from);
    const part = sheet.catalog.part("sink");
    if (part === undefined) {
      throw new Error("no sink");
    }
    expect(reachable.ports(part)).toEqual(["d"]);
    expect(reachable.ports(sheet.catalog.part("wire") ?? part)).toEqual([]);
    const tie = { from, port: "d", laid: false, turned: false };
    const component = Tying.component(sheet, part, tie, [12, 0], { turn: 0, mirror: false });
    if (component === undefined) {
      throw new Error("no component");
    }
    const [pin] = sheet.catalog.terminals(component);
    expect(pin?.at).toEqual([12, 0]);
    expect(component.at[0]).toBeGreaterThan(12);
    const edited = Tying.placed(sheet, component, tie);
    const after = new Sheet(edited?.design ?? sheet.design, sheet.catalog);
    expect(Made.nets(after)).toEqual(["H1.q K1.d"]);
    expect(Geometry.same(from, [3, 0])).toBe(true);
  });
});

describe("a part the wire in hand cannot join", () => {
  /** A wire from the source with one corner laid, and the tool of `part`. */
  const corner = (): Hand => {
    const hand = new Hand(Made.laid(["source", 0, 0]));
    hand.press(Made.at(hand.sheet, "H1.q"));
    hand.press([12, 6]);
    expect(hand.sheet.design.wires.length).toBeGreaterThan(0);
    return hand;
  };
  const take = (hand: Hand, part: string): void => {
    const { catalog } = hand.sheet;
    const found = catalog.part(part);
    if (found === undefined) {
      throw new Error(`no ${part}`);
    }
    const wire = new Reachable(hand.sheet, Made.at(hand.sheet, "H1.q"));
    hand.studio.pointing.hold(PaletteView.taken(hand.studio.store.get().tool, found, wire));
  };

  it("takes the piece laid back out of the drawing and says so", () => {
    const hand = corner();
    take(hand, "alien");
    expect(hand.sheet.design.wires).toEqual([]);
    expect(hand.studio.store.get().notice).toBe("alien does not join a made wire: the wire was taken back.");
    expect(hand.studio.store.get().tool.kind).toBe("place");
  });

  it("keeps the piece for a part that joins it", () => {
    const hand = corner();
    take(hand, "sink");
    expect(hand.sheet.design.wires.length).toBeGreaterThan(0);
    expect(hand.studio.store.get().notice).toBeUndefined();
  });

  it("says that the wire stays when another tool is taken or the wire is dropped", () => {
    const stays = "The wire stays in the drawing, open at its end.";
    const tooled = corner();
    tooled.studio.pointing.hold(TOOLS.ground);
    expect(tooled.studio.store.get().notice).toBe(stays);
    const dropped = corner();
    dropped.studio.pointing.cancel();
    expect(dropped.studio.store.get().notice).toBe(stays);
    const keyed = corner();
    keyed.key("g");
    expect(keyed.studio.store.get().notice).toBe(stays);
    const held = corner();
    take(held, "sink");
    held.studio.pointing.cancel();
    expect(held.studio.store.get().notice).toBe(stays);
  });

  it("is told from the others by a search made with the wire in hand", () => {
    const sheet = Made.laid(["source", 0, 0]);
    const wire = new Reachable(sheet, Made.at(sheet, "H1.q"));
    const apart = PaletteView.apart(PaletteView.search(sheet.catalog, "in"), wire);
    const ids = (hits: typeof apart.joining) => hits.flatMap((group) => group.found.map((each) => each.part.id));
    const all = PaletteView.apart(PaletteView.search(sheet.catalog, "in"), undefined);
    expect(all.others).toEqual([]);
    expect([...ids(apart.joining), ...ids(apart.others)].sort()).toEqual(ids(all.joining).sort());
    expect(ids(apart.joining)).not.toContain("wire");
    expect(ids(apart.others)).not.toContain("sink");
  });
});

describe("an offer and the drawing it was made for", () => {
  it("is taken away by a change of the drawing, and Enter does not then drop the wire", () => {
    const hand = new Hand(Made.laid(["source", 0, 0], ["wire", 24, 0], ["sink", 30, 20]));
    hand.press(Made.at(hand.sheet, "H1.q"));
    hand.press(Made.at(hand.sheet, "R1.p"));
    hand.studio.editing.select(hand.sheet.design.components.slice(2).map((each) => Keys.component(each)));
    hand.key("Delete");
    const { tool } = hand.studio.store.get();
    expect(tool.kind === "wire" && tool.offer === undefined && tool.laid !== true).toBe(true);
    expect(hand.key("Enter")).toBe(false);
  });
});

describe("a part the wire reaches through a converter", () => {
  /** The wire from the source, one corner laid, and the plain part taken. */
  const taken = (): Hand => {
    const hand = new Hand(Made.laid(["source", 0, 0]));
    hand.press(Made.at(hand.sheet, "H1.q"));
    hand.press([12, 6]);
    const part = hand.sheet.catalog.part("wire");
    if (part === undefined) {
      throw new Error("no wire");
    }
    const wire = new Reachable(hand.sheet, Made.at(hand.sheet, "H1.q"));
    hand.studio.pointing.hold(PaletteView.taken(hand.studio.store.get().tool, part, wire));
    return hand;
  };

  it("counts as joining in a search, and is marked so", () => {
    const sheet = Made.laid(["source", 0, 0]);
    const wire = new Reachable(sheet, Made.at(sheet, "H1.q"));
    const apart = PaletteView.apart(PaletteView.search(sheet.catalog, "wire"), wire);
    expect(apart.joining.flatMap((group) => group.found.map((each) => each.through))).toEqual([true]);
    expect(apart.others).toEqual([]);
  });

  it("is laid where it is put down, with the converter offered on the way to it", () => {
    const hand = taken();
    hand.press([30, 10]);
    const { tool, notice } = hand.studio.store.get();
    expect(notice).toBeUndefined();
    expect(tool.kind === "wire" && tool.offer !== undefined).toBe(true);
    expect(hand.sheet.design.components.map((each) => each.part)).toEqual(["source", "wire"]);
    expect(hand.key("Enter")).toBe(true);
    const placed = hand.sheet.design.components.find((each) => each.part === "out")?.name ?? "";
    expect(Made.nets(hand.sheet)).toEqual([`H1.q ${placed}.d`, `${placed}.y R1.p`]);
    hand.studio.editing.undo();
    expect(hand.sheet.design.components).toHaveLength(1);
    expect(hand.sheet.design.wires).toEqual([]);
  });
});
