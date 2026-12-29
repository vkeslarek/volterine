/** Every way a wire in hand is let go: what is taken back, what stays, and what is said of it. */

import { describe, expect, it } from "vitest";

import type { Backend } from "../../src/model/Backend";
import { Catalog } from "../../src/model/Catalog";
import type { Design } from "../../src/model/Design";
import type { Point } from "../../src/model/Geometry";
import { Json } from "../../src/model/Json";
import { Keys } from "../../src/model/Keys";
import { PaletteView } from "../../src/model/PaletteView";
import { Reachable } from "../../src/model/Reachable";
import { Sheet } from "../../src/model/Sheet";
import { States } from "../../src/model/State";
import { TOOLS } from "../../src/model/Tool";
import { Viewport } from "../../src/model/Viewport";
import { Hand, Made } from "./hand";

const STAYS = "The wire stays in the drawing, open at its end.";

/** A core that saves and runs without a word. */
class Core {
  public static backend(): Backend {
    const answers: Record<string, unknown> = {
      save_project: { issues: [], inTheWay: [] },
      start_run: { job: 1, analysis: null },
      poll_job: { state: "done", stage: "", elapsed: 0, share: null, issues: [] },
    };
    const never = (): Promise<never> => Promise.reject(new Error("no core"));
    return {
      call: (name) => (name in answers ? Promise.resolve(new Json(answers[name])) : never()),
      bytes: never,
      chooseFolder: undefined,
      guardClosing: () => () => undefined,
    };
  }
}

/** A studio with a source, and what a test does with a wire from it. */
class Wired extends Hand {
  public constructor(sheet: Sheet = Made.laid(["source", 0, 0])) {
    super(sheet, Core.backend());
  }

  public get said(): string | undefined {
    return this.studio.store.get().notice;
  }

  public get wires(): Design["wires"] {
    return this.sheet.design.wires;
  }

  public get parts(): string[] {
    return this.sheet.design.components.map((each) => each.part);
  }

  /** A wire from the source with one corner laid. */
  public static corner(): Wired {
    const hand = new Wired();
    hand.press(Made.at(hand.sheet, "H1.q"));
    hand.press([12, 6]);
    expect(hand.wires.length).toBeGreaterThan(0);
    return hand;
  }

  /** Takes a part as the palette does. */
  public take(id: string, dragging = false): void {
    const { catalog } = this.sheet;
    const part = catalog.part(id);
    if (part === undefined) {
      throw new Error(`no ${id}`);
    }
    const { tool } = this.studio.store.get();
    const from = tool.kind === "wire" ? tool.from : undefined;
    const wire = from === undefined ? undefined : new Reachable(this.sheet, from);
    this.studio.pointing.hold(PaletteView.taken(tool, part, wire), dragging);
  }

  /** Lays a part the wire reaches through a converter, then closes the offer. */
  public reachedAndClosed(): void {
    this.press(Made.at(this.sheet, "H1.q"));
    this.take("wire");
    this.press([30, 10]);
    this.key("Escape");
    expect(this.parts).toEqual(["source", "wire"]);
  }

  /** Another project beside this one. */
  public second(): void {
    const { tabs } = this.studio.store.get();
    const other = States.tab("q", Made.laid().design, new Viewport());
    this.studio.store.set({ tabs: [...tabs, other] });
  }

  public rightPress(at: Point): void {
    const viewport = this.studio.store.tab()?.viewport ?? new Viewport();
    this.studio.pointing.down({ screen: viewport.screen(at), button: 2, control: false, shift: false });
  }

  public control(key: string): void {
    this.studio.keyboard.press({ key, control: true, shift: false });
  }
}

describe("what the second verdict found", () => {
  it("keeps the part laid through a converter when a part that does not join is taken (F2)", () => {
    const hand = new Wired();
    hand.reachedAndClosed();
    hand.take("alien");
    expect(hand.parts).toEqual(["source", "wire"]);
    expect(hand.said).toBe("alien does not join a made wire.");
  });

  it("says that the wire stays when a param was changed meanwhile, and takes nothing (F2b)", () => {
    const hand = Wired.corner();
    hand.studio.editing.param("H1", "made", "1", false);
    const before = JSON.stringify(hand.sheet.design);
    hand.take("alien");
    expect(JSON.stringify(hand.sheet.design)).toBe(before);
    expect(hand.said).toBe("alien does not join a made wire: the wire stays in the drawing, open at its end.");
  });

  it("says nothing of a wire that stays when there is none (F2c)", () => {
    const hand = new Wired();
    hand.reachedAndClosed();
    hand.key("Escape");
    expect(hand.parts).toEqual(["source", "wire"]);
    expect(hand.said).toBeUndefined();
  });

  it("says that the wire stays when a copy is taken in hand (S6)", () => {
    const hand = new Wired();
    hand.studio.editing.select(hand.sheet.design.components.map((each) => Keys.component(each)));
    hand.control("c");
    hand.press(Made.at(hand.sheet, "H1.q"));
    hand.press([12, 6]);
    hand.control("v");
    expect(hand.said).toBe(STAYS);
  });

  it("says where the wire stays when another tab is opened, and still says it on the way back (S7)", () => {
    const hand = Wired.corner();
    hand.second();
    const named = "The wire stays in the drawing of p, open at its end.";
    hand.studio.projects.activate("q");
    expect(hand.said).toBe(named);
    hand.studio.projects.activate("p");
    expect(hand.said).toBe(named);
  });

  it("says that the wire stays after a param was changed (S8)", () => {
    const hand = Wired.corner();
    hand.studio.editing.param("H1", "made", "1", false);
    hand.key("Escape");
    expect(hand.said).toBe(STAYS);
  });
});

describe("every way of letting the wire go says that its pieces stay", () => {
  it.each<[string, (hand: Wired) => void]>([
    ["Escape", (hand) => hand.key("Escape")],
    [
      "the right button",
      (hand) => {
        hand.rightPress([20, 20]);
      },
    ],
    ["the key of the wire tool again", (hand) => hand.key("w")],
    ["the key of the ground", (hand) => hand.key("g")],
    ["the key of the label", (hand) => hand.key("l")],
    ["the key of the probe", (hand) => hand.key("p")],
    [
      "a button or entry that takes a tool",
      (hand) => {
        hand.studio.pointing.hold(TOOLS.ground);
      },
    ],
    [
      "a click at the tip, which ends the wire",
      (hand) => {
        hand.press([12, 6]);
      },
    ],
    [
      "the tab in view pressed again",
      (hand) => {
        hand.studio.projects.activate("p");
      },
    ],
  ])("%s", (_, act) => {
    const hand = Wired.corner();
    act(hand);
    expect(hand.said).toContain("The wire stays in the drawing");
    expect(hand.wires.length).toBeGreaterThan(0);
    const { tool } = hand.studio.store.get();
    expect(tool.kind === "wire" && tool.from !== undefined).toBe(false);
  });

  it.each<[string, (hand: Wired) => void]>([
    ["Escape", (hand) => hand.key("Escape")],
    ["another tool", (hand) => hand.key("g")],
    [
      "another part",
      (hand) => {
        hand.take("alien");
      },
    ],
    [
      "the button that drops the part",
      (hand) => {
        hand.studio.editing.discard();
      },
    ],
    [
      "a copy",
      (hand) => {
        hand.studio.editing.paste();
      },
    ],
    [
      "another tab",
      (hand) => {
        hand.studio.projects.activate("q");
      },
    ],
  ])("with a part in hand for its end: %s", (_, act) => {
    const hand = new Wired();
    hand.second();
    hand.studio.store.set({ clipboard: undefined });
    hand.studio.editing.select(hand.sheet.design.components.map((each) => Keys.component(each)));
    hand.studio.editing.copy();
    hand.press(Made.at(hand.sheet, "H1.q"));
    hand.press([12, 6]);
    hand.take("sink");
    act(hand);
    expect(hand.said).toContain("The wire stays in the drawing");
  });

  it("keeps the part and the offer when a part is dragged from the palette", () => {
    const hand = new Wired();
    hand.press(Made.at(hand.sheet, "H1.q"));
    hand.take("wire", true);
    const viewport = hand.studio.store.tab()?.viewport ?? new Viewport();
    hand.studio.pointing.up(viewport.screen([30, 10]));
    const { tool } = hand.studio.store.get();
    expect(tool.kind === "wire" && tool.offer !== undefined).toBe(true);
  });

  it("says it when a part dragged to the sheet cannot lie there", () => {
    const hand = Wired.corner();
    hand.take("sink", true);
    const viewport = hand.studio.store.tab()?.viewport ?? new Viewport();
    hand.studio.pointing.up(viewport.screen([3, 0]));
    expect(hand.said).toContain("Not there");
    expect(hand.said).toContain(STAYS);
    expect(hand.studio.store.get().tool.kind).toBe("select");
  });

  it("says it when Undo leaves an earlier piece behind, and nothing when it takes all", () => {
    const hand = Wired.corner();
    hand.studio.editing.undo();
    expect(hand.wires).toEqual([]);
    expect(hand.said).toBeUndefined();
    const twice = Wired.corner();
    twice.studio.editing.param("H1", "made", "1", false);
    twice.press([20, 12]);
    twice.control("z");
    expect(twice.wires.length).toBeGreaterThan(0);
    expect(twice.said).toBe(STAYS);
  });

  it("says it when the drawing is run", async () => {
    const hand = Wired.corner();
    await hand.studio.runner.start("start_run");
    expect(hand.said).toBe(STAYS);
    expect(hand.studio.store.get().tool.kind).toBe("select");
  });

  it("says it when the project is closed with the pieces saved, and not when they are thrown away", async () => {
    const saved = Wired.corner();
    saved.second();
    saved.studio.projects.close("p");
    await saved.studio.projects.saveAndClose("p");
    expect(saved.said).toBe("The wire stays in the drawing of p, open at its end.");
    expect(saved.studio.store.get().tool.kind).toBe("select");
    const thrown = Wired.corner();
    thrown.second();
    thrown.studio.projects.close("p", true);
    expect(thrown.said).toBeUndefined();
    expect(thrown.studio.store.get().tool.kind).toBe("select");
  });

  it("says it when a part is removed from the middle of what was laid", () => {
    const hand = Wired.corner();
    const [first] = hand.wires;
    hand.studio.editing.select(first === undefined ? [] : [Keys.wire(first)]);
    hand.key("Delete");
    const { tool } = hand.studio.store.get();
    expect(hand.wires.length === 0 || hand.said === STAYS).toBe(true);
    expect(tool.kind === "wire" && tool.from !== undefined).toBe(false);
  });

  it("drops the wire in silence when the part it comes from is removed with it", () => {
    const hand = Wired.corner();
    hand.studio.editing.select(hand.sheet.design.components.map((each) => Keys.component(each)));
    hand.key("Delete");
    expect(hand.wires).toEqual([]);
    expect(hand.said).toBeUndefined();
  });

  it("takes pieces back as if never laid when nothing else was done", () => {
    const hand = Wired.corner();
    hand.take("alien");
    expect(hand.wires).toEqual([]);
    expect(hand.studio.store.tab()?.history.canUndo()).toBe(false);
    expect(hand.studio.store.tab()?.history.canRedo()).toBe(false);
  });

  it("takes back the pieces laid after a converter's part, and leaves the part", () => {
    const hand = new Wired();
    hand.reachedAndClosed();
    const placed = JSON.stringify(hand.sheet.design);
    hand.press([12, 6]);
    expect(hand.wires.length).toBeGreaterThan(0);
    hand.take("alien");
    expect(JSON.stringify(hand.sheet.design)).toBe(placed);
    expect(hand.said).toBe("alien does not join a made wire: the wire was taken back.");
    hand.studio.editing.undo();
    expect(hand.parts).toEqual(["source"]);
  });

  it("keeps the pieces laid before a converter's part", () => {
    const hand = Wired.corner();
    hand.take("wire");
    hand.press([30, 10]);
    hand.key("Escape");
    const before = JSON.stringify(hand.sheet.design);
    hand.take("alien");
    expect(JSON.stringify(hand.sheet.design)).toBe(before);
    expect(hand.said).toContain("the wire stays in the drawing");
  });
});

describe("a name a part shares with a part reached through a converter", () => {
  it("is taken by the part that joins directly first", () => {
    const made = Made.catalog();
    const titles: Record<string, string> = { wire: "Inductor", sink: "Inverter" };
    const catalog = new Catalog({
      ...made.data,
      parts: made.data.parts.map((part) => ({ ...part, title: titles[part.id] ?? part.title })),
    });
    const sheet = Made.laid(["source", 0, 0]);
    const wire = new Reachable(sheet, Made.at(sheet, "H1.q"));
    const apart = PaletteView.apart(PaletteView.search(catalog, "in"), wire);
    const found = PaletteView.listed(apart).map((each) => each.part.title);
    expect(found.indexOf("Inverter")).toBeLessThan(found.indexOf("Inductor"));
    expect(found.slice(0, 2)).toEqual(["in", "Inverter"]);
  });
});

describe("what the third verdict found", () => {
  it("takes a wire back from a crossing without leaving the two nets joined (F3)", () => {
    const sheet = Made.laid(["source", 0, 0], ["sink", 11, 16], ["source", 0, 8], ["sink", 12, 8]);
    const crossed = new Sheet(
      sheet.wired([
        [3, 0, 7, 0],
        [7, 0, 7, 16],
        [7, 16, 14, 16],
        [3, 8, 15, 8],
      ]),
      sheet.catalog,
    );
    const hand = new Wired(crossed);
    const before = JSON.stringify(hand.sheet.design);
    expect(Made.nets(hand.sheet)).toEqual(["H1.q K1.d", "H2.q K2.d"]);
    hand.key("w");
    hand.press([7, 8]);
    hand.press([10, 12]);
    expect(Made.nets(hand.sheet)).not.toEqual(["H1.q K1.d", "H2.q K2.d"]);
    hand.take("alien");
    expect(JSON.stringify(hand.sheet.design)).toBe(before);
    expect(hand.said).toBe("alien does not join a made wire: the wire was taken back.");
  });

  it("keeps a part turned onto the wire on its net (F4)", () => {
    const sheet = Made.laid(["wire", 6, 4]);
    const grounded = new Sheet(sheet.grounded([9, 10]).design, sheet.catalog);
    const hand = new Wired(new Sheet(grounded.wired([[9, 4, 9, 10]]), sheet.catalog));
    hand.studio.editing.select(["component:R1"]);
    hand.key("w");
    hand.press([9, 10]);
    hand.press([6, 7]);
    hand.key("r");
    const before = JSON.stringify(hand.sheet.design);
    hand.take("alien");
    expect(JSON.stringify(hand.sheet.design)).toBe(before);
    expect(hand.said).toContain("does not join");
    expect(hand.wires.length).toBeGreaterThan(0);
  });
});

describe("the article of the notice", () => {
  it.each([
    ["alien", "H1.q", "made"],
    ["source", "A1.x", "alien"],
  ])("is chosen by the word: a %s from %s", (part, terminal, type) => {
    const hand = new Wired(Made.laid(["source", 0, 0], ["alien", 0, 20]));
    hand.press(Made.at(hand.sheet, terminal));
    hand.take(part);
    const article = type === "alien" ? "an" : "a";
    expect(hand.said).toBe(`${part} does not join ${article} ${type} wire.`);
  });
});
