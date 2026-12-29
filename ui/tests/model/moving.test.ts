/** The rules of moving: which wires change when parts and marks are moved, turned or flipped, against whole lists. */

import { describe, expect, it } from "vitest";

import { Connectivity } from "../../src/model/Connectivity";
import type { Design, Probe } from "../../src/model/Design";
import { Geometry, type Point, type Segment } from "../../src/model/Geometry";
import { Intrusions, type Inlet } from "../../src/model/Intrusions";
import { Keys } from "../../src/model/Keys";
import { Moving, Transforms, type Transform } from "../../src/model/Moving";
import { Sheet } from "../../src/model/Sheet";
import { Sliding } from "../../src/model/Sliding";
import { WireSet } from "../../src/model/Wires";
import { Bench, Dice, Drawing, Seeds } from "./support";

/** Drawings made by hand, and what a move makes of them. */
class Scene {
  public static wires(design: Design | undefined): string[] {
    return (design?.wires ?? []).map((wire) => wire.join(",")).sort();
  }

  public static list(...wires: string[]): string[] {
    return wires.sort();
  }

  /** `design` with the wires given, in normal form. */
  public static wired(design: Design, ...wires: Segment[]): Design {
    return Bench.sheet(design).wired(wires);
  }

  public static moved(design: Design, keys: string[], by: Point): Design | undefined {
    return Scene.changed(design, keys, Transforms.shift(by));
  }

  public static changed(design: Design, keys: string[], transform: Transform): Design | undefined {
    return new Moving(Bench.sheet(design), new Set(keys), transform).apply()?.design;
  }

  /** `design` with a part at each end of what is to hold its place: `at` the middle of a part, turned `turn`. */
  public static held(design: Design, ...ends: [Point, number][]): Design {
    return ends.reduce((found, [at, turn]) => Bench.laid(found, "two", at, turn), design);
  }

  /** A rail from (-10, 0) to (10, 0) between two parts, which therefore stays. */
  public static rail(design: Design): Design {
    return Scene.wired(Scene.held(design, [[-13, 0], 0], [[13, 0], 0]), [-10, 0, 10, 0]);
  }

  /** The loop of the user's picture: a source on the left, a resistor on top, a ground at the lower right. */
  public static loop(): Design {
    const source = Bench.laid(Bench.sheet().design, "two", [0, 6], 1);
    const both = Bench.laid(source, "two", [14, -2]);
    const wired = Scene.wired(
      both,
      [0, -2, 0, 3],
      [0, -2, 11, -2],
      [17, -2, 26, -2],
      [26, -2, 26, 15],
      [0, 15, 26, 15],
      [0, 9, 0, 15],
    );
    return Bench.sheet(wired).grounded([26, 15]).design;
  }
}

describe("moving leaves the person's path alone", () => {
  const V1 = "component:R1";

  it("the user's loop: the source moved one left takes its two pieces and no other", () => {
    const moved = Scene.moved(Scene.loop(), [V1], [-1, 0]);
    expect(Scene.wires(moved)).toEqual(
      Scene.list("-1,-2,-1,3", "-1,-2,11,-2", "-1,9,-1,15", "-1,15,26,15", "17,-2,26,-2", "26,-2,26,15"),
    );
    expect(moved?.grounds).toEqual([[26, 15]]);
  });

  it("(a) along its wire one piece grows and the other shrinks, and back gives the same drawing", () => {
    const down = Scene.moved(Scene.loop(), [V1], [0, 1]);
    expect(Scene.wires(down)).toEqual(
      Scene.list("0,-2,0,4", "0,-2,11,-2", "0,10,0,15", "0,15,26,15", "17,-2,26,-2", "26,-2,26,15"),
    );
    const back = Scene.moved(down ?? Scene.loop(), [V1], [0, -1]);
    expect(Scene.wires(back)).toEqual(Scene.wires(Scene.loop()));
  });

  it("(a) across its wire and back as a second drag gives the same drawing", () => {
    const left = Scene.moved(Scene.loop(), [V1], [-3, 0]);
    const back = Scene.moved(left ?? Scene.loop(), [V1], [3, 0]);
    expect(Scene.wires(back)).toEqual(Scene.wires(Scene.loop()));
    expect(back?.grounds).toEqual([[26, 15]]);
  });

  const line = (): Design => {
    let design = Bench.sheet().design;
    for (const x of [0, 12, 24]) {
      design = Bench.laid(design, "two", [x, 0]);
    }
    return Scene.wired(design, [3, 0, 9, 0], [15, 0, 21, 0]);
  };

  it("(b) a part between two that stay slides both pieces, with a new one at each held end", () => {
    expect(Scene.wires(Scene.moved(line(), ["component:R2"], [0, 4]))).toEqual(
      Scene.list("3,0,3,4", "3,4,9,4", "15,4,21,4", "21,0,21,4"),
    );
  });

  it("(c) a tap next to the terminal slides along its rail", () => {
    const capacitor = Bench.laid(Bench.sheet().design, "two", [0, 7], 1);
    const tapped = Scene.wired(Scene.rail(capacitor), [0, 0, 0, 4]);
    expect(Scene.wires(Scene.moved(tapped, [V1], [4, 0]))).toEqual(Scene.list("-10,0,4,0", "4,0,10,0", "4,0,4,4"));
  });

  it("(d) a terminal on the middle of a wire gets a lead and the wire stays", () => {
    const capacitor = Bench.laid(Bench.sheet().design, "two", [0, 3], 1);
    const on = Scene.rail(capacitor);
    expect(Scene.wires(Scene.moved(on, [V1], [0, 3]))).toEqual(Scene.list("-10,0,0,0", "0,0,10,0", "0,0,0,3"));
  });

  it("(e) a ground at a corner, dragged, gets a lead and the corner stays", () => {
    const ends = Scene.held(Bench.sheet().design, [[0, -9], 1], [[-9, 0], 0]);
    const corner = Scene.wired(ends, [0, -6, 0, 0], [-6, 0, 0, 0]);
    const grounded = Bench.sheet(corner).grounded([0, 0]).design;
    const moved = Scene.moved(grounded, ["ground:0,0"], [4, 3]);
    expect(Scene.wires(moved)).toEqual(Scene.list("-6,0,0,0", "0,-6,0,0", "0,0,4,0", "4,0,4,3"));
    expect(moved?.grounds).toEqual([[4, 3]]);
  });

  it("a ground at the end of its wire stretches the wire", () => {
    const hung = Scene.wired(Bench.laid(Bench.sheet().design, "two", [0, 0]), [3, 0, 3, 5]);
    const grounded = Bench.sheet(hung).grounded([3, 5]).design;
    const down = Scene.moved(grounded, ["ground:3,5"], [0, 3]);
    expect(Scene.wires(down)).toEqual(["3,0,3,8"]);
    expect(down?.grounds).toEqual([[3, 8]]);
  });

  it("a voltage probe dragged grows a wire and keeps reading its net, and back gives the same drawing", () => {
    const probed: Probe = { id: "probe1", name: "probe1", measures: "voltage", at: [6, 0] };
    const design = { ...line(), probes: [probed] };
    const moved = Scene.moved(design, ["probe:probe1"], [0, -4]);
    expect(moved?.probes[0]?.at).toEqual([6, -4]);
    expect(Scene.wires(moved)).toContain("6,-4,6,0");
    const nets = new Connectivity(Bench.sheet(moved));
    expect(nets.netAt([6, -4])).toBe(nets.netOfTerminal("R1.n"));
    const back = Scene.moved(moved ?? design, ["probe:probe1"], [0, 4]);
    expect(Scene.wires(back)).toEqual(Scene.wires(design));
  });

  it("a part laid in series on a wire is moved off with both pieces, and no gap is left", () => {
    const series = Bench.laid(Scene.wired(Bench.sheet().design, [-10, 0, 10, 0]), "two", [0, 0]);
    expect(Scene.wires(series)).toEqual(Scene.list("-10,0,-3,0", "3,0,10,0"));
    expect(Scene.wires(Scene.moved(series, [V1], [0, 4]))).toEqual(Scene.list("-10,4,-3,4", "3,4,10,4"));
  });

  it("an open part dropped with both terminals on a wire is put in series", () => {
    const open = Bench.laid(Scene.wired(Bench.sheet().design, [-10, 8, 10, 8]), "two", [0, 0]);
    expect(Scene.wires(Scene.moved(open, [V1], [0, 8]))).toEqual(Scene.list("-10,8,-3,8", "3,8,10,8"));
  });

  it("an anchor laid on a wire joins it, a stretched piece through a terminal is refused", () => {
    const apart = Scene.wired(Bench.laid(Bench.sheet().design, "two", [0, 0]), [-10, 8, 10, 8]);
    const joined = Scene.moved(apart, [V1], [-10, 8]);
    const nets = new Connectivity(Bench.sheet(joined));
    expect(nets.netOfTerminal("R1.n")).toBe(nets.netAt([-10, 8]));
    expect(
      Bench.sheet(joined)
        .connections()
        .filter((each) => !each.joined),
    ).toContainEqual({
      at: [-10, 8],
      joined: false,
    });
    // R2 moved along its wire so far that the wire runs through R1.
    expect(Scene.moved(line(), ["component:R3"], [-27, 0])).toBeUndefined();
  });

  it("two parts joined move together, with the wire between them and no other", () => {
    const moved = Scene.moved(line(), [V1, "component:R2"], [0, 5]);
    expect(Scene.wires(moved)).toEqual(Scene.list("3,5,9,5", "15,5,21,5", "21,0,21,5"));
  });

  it("four turns and two flips of an unconnected selection give the first drawing", () => {
    let design = Bench.laid(Bench.sheet().design, "two", [0, 0]);
    design = Bench.laid(design, "three", [9, 4], 1, true);
    design = Bench.sheet(design).grounded([4, 10]).design;
    const keys = [V1, "component:M1", "ground:4,10"];
    let turned: Design = design;
    let chosen = keys;
    for (let count = 0; count < 4; count += 1) {
      const sheet = Bench.sheet(turned);
      const edited = new Moving(
        sheet,
        new Set(chosen),
        Transforms.turn(Transforms.pivot(sheet, new Set(chosen))),
      ).apply();
      turned = edited?.design ?? turned;
      chosen = [...(edited?.keys ?? [])];
    }
    expect(turned).toEqual(design);
    for (let count = 0; count < 2; count += 1) {
      const sheet = Bench.sheet(turned);
      const flip = Transforms.flipAcross(Transforms.pivot(sheet, new Set(chosen)));
      const edited = new Moving(sheet, new Set(chosen), flip).apply();
      turned = edited?.design ?? turned;
      chosen = [...(edited?.keys ?? [])];
    }
    expect(turned).toEqual(design);
  });

  it("a part wired on both sides still flips: the two pieces are drawn again and the rest stays", () => {
    const flipped = Scene.changed(line(), ["component:R2"], Transforms.flipAcross([12, 0]));
    expect(flipped).toBeDefined();
    expect(Drawing.nets(Bench.sheet(flipped))).toEqual(Drawing.nets(Bench.sheet(line())));
  });

  it("a ground rides the wire it is on when the wire slides, and a label too", () => {
    const run = Scene.wired(Bench.laid(Bench.sheet().design, "two", [0, 0]), [3, 0, 3, 6], [3, 6, 12, 6]);
    const marked = Bench.sheet(Bench.sheet(run).grounded([8, 6]).design).labelled([10, 6], "out").design;
    const slid = new Sliding(Bench.sheet(marked), [3, 6, 12, 6], [0, 2]).apply();
    expect(slid?.design.grounds).toEqual([[8, 8]]);
    expect(slid?.design.labels.map((label) => label.at)).toEqual([[10, 8]]);
    expect(Scene.wires(slid?.design)).toEqual(Scene.list("3,0,3,8", "3,8,12,8"));
  });

  it("labels no longer cut stored wires", () => {
    const labelled = Bench.sheet(Scene.wired(Bench.sheet().design, [0, 0, 10, 0])).labelled([5, 0], "mid").design;
    expect(Scene.wires(labelled)).toEqual(["0,0,10,0"]);
  });
});

describe("a voltage probe only looks, and a path keeps out of the parts", () => {
  /** Two wires between parts, a voltage probe above the upper one at the end of its own lead. */
  const probed = (): Design => {
    const ends = Scene.held(Bench.sheet().design, [[-13, 0], 0], [[13, 0], 0], [[-13, 8], 0], [[13, 8], 0]);
    const wired = Scene.wired(ends, [-10, 0, 10, 0], [-10, 8, 10, 8], [0, -4, 0, 0]);
    return { ...wired, probes: [{ id: "probe1", name: "probe1", measures: "voltage", at: [0, -4] }] };
  };

  it("a probe dropped on another net takes its measurement there, and the lead it hung from goes", () => {
    const moved = Scene.moved(probed(), ["probe:probe1"], [4, 12]);
    expect(moved?.probes[0]?.at).toEqual([4, 8]);
    expect(Scene.wires(moved)).toEqual(Scene.list("-10,0,10,0", "-10,8,10,8"));
    expect(Drawing.nets(Bench.sheet(moved))).toEqual(Drawing.nets(Bench.sheet(probed())));
  });

  /** Whether no wire runs through a part, or back from a terminal along its lead. */
  const isClear = (design: Design | undefined): boolean => {
    const sheet = Bench.sheet(design);
    const bodies = new Intrusions(sheet.catalog, sheet.design.components);
    const inlets = sheet.design.components.flatMap((component) =>
      sheet.catalog.terminals(component).map((terminal): Inlet => {
        const [across, down] = Geometry.between(terminal.at, component.at);
        const inward: Point = Math.abs(down) > Math.abs(across) ? [0, Math.sign(down)] : [Math.sign(across), 0];
        return { at: terminal.at, inward };
      }),
    );
    return bodies.count(sheet.design.wires) === 0 && Intrusions.inward(sheet.design.wires, inlets) === 0;
  };

  it("a part wired on both sides, turned either way, gets wires that leave its terminals outwards", () => {
    const ends = Scene.held(Bench.sheet().design, [[0, 0], 0], [[-14, 0], 0], [[14, 0], 0]);
    const wired = Scene.wired(ends, [-11, 0, -3, 0], [3, 0, 11, 0]);
    for (const quarters of [1, 3]) {
      const turned = Scene.changed(wired, ["component:R1"], Transforms.turn([0, 0], quarters));
      expect(turned).toBeDefined();
      expect(isClear(turned)).toBe(true);
    }
  });

  it("a three-terminal part flipped top to bottom gets no wire through itself", () => {
    const parts = Bench.laid(Scene.held(Bench.sheet().design, [[2, -12], 1], [[2, 12], 1]), "three", [0, 0]);
    const wired = Scene.wired(parts, [2, -9, 2, -3], [2, 3, 2, 9]);
    const flipped = Scene.changed(wired, ["component:M1"], Transforms.flipDown([0, 0]));
    expect(flipped).toBeDefined();
    expect(isClear(flipped)).toBe(true);
  });

  it("a wire that stretching would run across a part bends elsewhere", () => {
    const ends = Scene.held(Bench.sheet().design, [[-13, 0], 0], [[0, 6], 0], [[6, 10], 1]);
    const wired = Scene.wired(ends, [-10, 0, -3, 0]);
    const moved = Scene.moved(wired, ["component:R2"], [13, 0]);
    expect(moved).toBeDefined();
    expect(isClear(moved)).toBe(true);
  });
});

/** Random drawings with marks, and random moves of random selections. */
class Gamble {
  public static drawing(dice: Dice): Design {
    let design = Bench.sheet().design;
    for (let place = 0; place < 9; place += 1) {
      const at: Point = [(place % 3) * 14 + dice.below(3), Math.floor(place / 3) * 12 + dice.below(3)];
      design = Bench.laid(design, dice.below(3) === 0 ? "three" : "two", at, dice.below(4), dice.below(2) === 0);
    }
    for (let joins = 0; joins < 8; joins += 1) {
      design = Gamble.joined(design, dice);
    }
    return Gamble.marked(design, dice);
  }

  private static joined(design: Design, dice: Dice): Design {
    const sheet = Bench.sheet(design);
    const terminals = sheet.terminals();
    const [from, to] = [terminals[dice.below(terminals.length)], terminals[dice.below(terminals.length)]];
    if (from === undefined || to === undefined || from === to) {
      return design;
    }
    const wired = sheet.wired(sheet.route(from.at, to.at, dice.below(2) === 0));
    const expected = Drawing.joined(sheet, from.id, to.id);
    return Drawing.nets(Bench.sheet(wired)).join("|") === expected.join("|") ? wired : design;
  }

  /** A ground, a label and a voltage probe, each on an end of some wire. */
  private static marked(design: Design, dice: Dice): Design {
    const ends = design.wires.flatMap((wire) => Geometry.ends(wire));
    const pick = (): Point => ends[dice.below(ends.length)] ?? [0, 0];
    const grounded = Bench.sheet(design).grounded(pick()).design;
    const labelled = Bench.sheet(grounded).labelled(pick(), "tag").design;
    return { ...labelled, probes: [{ id: "probe1", name: "probe1", measures: "voltage", at: pick() }] };
  }

  /** One or two parts, or a mark. */
  public static selection(design: Design, dice: Dice): string[] {
    const part = (): string => {
      const found = design.components[dice.below(design.components.length)];
      return found === undefined ? "" : Keys.component(found);
    };
    const marks = [
      ...design.grounds.map((at) => Keys.ground(at)),
      ...design.labels.map((label) => Keys.label(label)),
      ...design.probes.map((probe) => Keys.probe(probe)),
    ];
    switch (dice.below(3)) {
      case 0:
        return [part(), part()];
      case 1:
        return [marks[dice.below(marks.length)] ?? part()];
      default:
        return [part()];
    }
  }

  /** The nets of the terminals and marks, as sets, each element named. */
  public static partition(sheet: Sheet): Map<string, string> {
    const nets = new Connectivity(sheet);
    const found = new Map(nets.terminalNets());
    sheet.markPoints().forEach((at, place) => found.set(`mark ${String(place)}`, nets.netAt(at)));
    return found;
  }

  /**
   * Whether nets parted, or were joined other than by what was shifted coming to lie on a terminal, mark or wire that stayed.
   * The joins a place shows are worked out here from the drawing before, apart from the code under test.
   */
  /** The marks of the voltage probes that moved: they only look, so the net they read may change. */
  public static lookers(before: Sheet, after: Sheet): Set<string> {
    const first = before.design.grounds.length + before.design.labels.length;
    const placed = before.design.probes.filter((probe) => probe.at !== undefined);
    return new Set(
      placed.flatMap((probe, place) => {
        const now = after.design.probes.find((each) => each.name === probe.name)?.at;
        const moved = probe.at !== undefined && now !== undefined && !Geometry.same(probe.at, now);
        return probe.measures === "voltage" && moved ? [`mark ${String(first + place)}`] : [];
      }),
    );
  }

  public static faults(before: Sheet, after: Sheet, keys: ReadonlySet<string>, turned: boolean): string[] {
    const [was, is] = [Gamble.partition(before), Gamble.partition(after)];
    const faults: string[] = [];
    const lookers = Gamble.lookers(before, after);
    for (const [one, net] of was) {
      for (const [other, second] of was) {
        if (!lookers.has(one) && !lookers.has(other) && net === second && is.get(one) !== is.get(other)) {
          faults.push(`parted ${one} ${other}`);
        }
      }
    }
    const moved = [
      ...after.design.components
        .filter((component) => keys.has(Keys.component(component)))
        .flatMap((component) => after.catalog.terminals(component).map((terminal) => terminal.id)),
    ];
    const marksBefore = before.markPoints();
    const marksAfter = after.markPoints();
    marksAfter.forEach((at, place) => {
      if (!Geometry.same(at, marksBefore[place] ?? at)) {
        moved.push(`mark ${String(place)}`);
      }
    });
    const nets = new Connectivity(before);
    const placeOf = (id: string): Point => {
      const terminal = after.terminals().find((each) => each.id === id);
      return terminal?.at ?? marksAfter[Number(id.slice(5))] ?? [0, 0];
    };
    const allowed = new Map<string, string>();
    const root = (net: string): string => {
      const next = allowed.get(net);
      return next === undefined ? net : root(next);
    };
    const join = (one: string, other: string): void => {
      if (root(one) !== root(other)) {
        allowed.set(root(one), root(other));
      }
    };
    // A turn or flip is not shown before it is made: whatever it lays anything on, it joins nothing.
    for (const id of turned ? [] : moved) {
      const at = placeOf(id);
      const net = was.get(id) ?? "";
      for (const wire of before.design.wires.filter((each) => Geometry.liesOn(each, at))) {
        join(net, nets.netOfWire(wire));
      }
      for (const [other, second] of was) {
        if (!moved.includes(other) && Geometry.same(placeOf(other), at)) {
          join(net, second);
        }
      }
    }
    for (const [one, net] of was) {
      for (const [other, second] of was) {
        if (is.get(one) === is.get(other) && root(net) !== root(second)) {
          faults.push(`joined ${one} ${other}`);
        }
      }
    }
    return faults;
  }

  /** Every unit step of every wire. */
  private static covered(wires: readonly Segment[]): Set<string> {
    const steps = new Set<string>();
    for (const [x1, y1, x2, y2] of wires) {
      const across = y1 === y2;
      for (let value = across ? x1 : y1; value < (across ? x2 : y2); value += 1) {
        steps.add(across ? `h${String(value)},${String(y1)}` : `v${String(x1)},${String(value)}`);
      }
    }
    return steps;
  }

  /** The pieces that hang together, without passing what moves, with a terminal or mark that stays. */
  private static held(
    before: Sheet,
    pieces: readonly Segment[],
    anchors: ReadonlySet<string>,
    keys: ReadonlySet<string>,
  ): Set<Segment> {
    const staying = before.design.components.filter((component) => !keys.has(Keys.component(component)));
    const reached = new Set(
      [
        ...staying.flatMap((component) => before.catalog.terminals(component).map((terminal) => terminal.at)),
        ...before.stayingMarks(keys),
      ].map((at) => Geometry.key(at)),
    );
    const found = new Set<Segment>();
    for (let grown = -1; grown !== found.size;) {
      grown = found.size;
      for (const piece of pieces) {
        const ends = Geometry.ends(piece).map((end) => Geometry.key(end));
        if (ends.some((end) => reached.has(end))) {
          found.add(piece);
          ends.filter((end) => !anchors.has(end)).forEach((end) => reached.add(end));
        }
      }
    }
    return found;
  }

  /**
   * The pieces that were lost though they neither end at what moved, nor meet a piece that does, nor hang together with
   * nothing that stays.
   */
  public static lost(before: Sheet, after: Sheet, keys: ReadonlySet<string>, turned = false): Segment[] {
    const chosen = before.design.components.filter((component) => keys.has(Keys.component(component)));
    const anchors = new Set(
      [
        ...chosen.flatMap((component) => before.catalog.terminals(component).map((terminal) => terminal.at)),
        ...before.chosenMarks(keys),
      ].map((at) => Geometry.key(at)),
    );
    const terminals = before.terminals().map((terminal) => terminal.at);
    const pieces = WireSet.normal(before.design.wires, [...terminals, ...before.markPoints()]);
    const beside = (ends: ReadonlySet<string>): Set<string> =>
      new Set(
        pieces
          .filter((piece) => Geometry.ends(piece).some((end) => ends.has(Geometry.key(end))))
          .flatMap((piece) => Geometry.ends(piece).map((end) => Geometry.key(end))),
      );
    // The pieces at an anchor, and the neighbour at the far end of each, which a slide stretches or folds away.
    let touched = beside(beside(anchors));
    // A turn or flip may draw a path again from the first joint: its corners, where only two pieces meet, go with it.
    for (let size = 0; turned && size < touched.size;) {
      size = touched.size;
      const corners = [...touched].filter((key) => {
        return pieces.filter((piece) => Geometry.ends(piece).some((end) => Geometry.key(end) === key)).length === 2;
      });
      touched = new Set([...touched, ...beside(new Set(corners))]);
    }
    const kept = Gamble.covered(after.design.wires);
    const held = Gamble.held(before, pieces, anchors, keys);
    // A part laid in series takes the place of the wire between its terminals.
    const series = after.design.components
      .filter((component) => keys.has(Keys.component(component)))
      .map((component) => after.catalog.terminals(component).map((terminal) => terminal.at));
    return pieces
      .filter((piece) => held.has(piece))
      .filter((piece) =>
        series.every(([one, other]) => {
          return (
            one === undefined || other === undefined || !Geometry.liesOn(piece, one) || !Geometry.liesOn(piece, other)
          );
        }),
      )
      .filter((piece) => !Geometry.ends(piece).some((end) => touched.has(Geometry.key(end))))
      .filter((piece) => [...Gamble.covered([piece])].some((step) => !kept.has(step)));
  }
}

describe("random moves on random drawings", () => {
  it("part no net, join none that is not shown, leave the other wires, and come back", { timeout: 120_000 }, () => {
    let tried = 0;
    let made = 0;
    let series = 0;
    const faults: string[] = [];
    for (let seed = 1; seed <= Seeds.count(20, 150); seed += 1) {
      const dice = new Dice(seed * 7);
      let design = Gamble.drawing(dice);
      for (let step = 0; step < 15; step += 1) {
        const keys = new Set(Gamble.selection(design, dice));
        const sheet = Bench.sheet(design);
        const kind = dice.below(5);
        const pivot = Transforms.pivot(sheet, keys);
        const transform =
          [Transforms.turn(pivot), Transforms.flipAcross(pivot), Transforms.flipDown(pivot)][kind] ??
          Transforms.shift([dice.below(17) - 8, dice.below(17) - 8]);
        tried += 1;
        const still = new Moving(sheet, keys, Transforms.shift([0, 0])).apply();
        expect(still?.design.wires).toEqual(design.wires);
        const edited = new Moving(sheet, keys, transform).apply();
        if (edited === undefined) {
          continue;
        }
        made += 1;
        const after = Bench.sheet(edited.design);
        const wrong = Gamble.faults(sheet, after, keys, kind < 3);
        const terminals = Drawing.nets(after).join("|") !== Drawing.nets(sheet).join("|");
        // A part put in series parts the wire on purpose; every other move must keep the rules.
        if (wrong.length > 0 && wrong.every((fault) => fault.startsWith("parted")) && terminals) {
          series += 1;
        } else {
          faults.push(...wrong.map((fault) => `seed ${String(seed)} step ${String(step)}: ${fault}`));
        }
        for (const piece of Gamble.lost(sheet, after, keys, kind < 3)) {
          faults.push(`seed ${String(seed)} step ${String(step)} kind ${String(kind)}: lost ${piece.join()}`);
        }
        expect(Drawing.isSquare(edited.design)).toBe(true);
        design = edited.design;
      }
    }
    console.log(`random marks and parts: ${String(made)} of ${String(tried)} made, ${String(series)} put in series`);
    expect(faults.slice(0, 8)).toEqual([]);
    expect(series).toBeLessThan(made / 100);
    expect(made).toBeGreaterThan(tried * 0.6);
  });
});
