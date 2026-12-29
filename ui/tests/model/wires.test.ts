/** Wires as connections: they follow what is moved, turned, flipped, slid and removed, and no net changes silently. */

import { describe, expect, it } from "vitest";

import { Connectivity } from "../../src/model/Connectivity";
import type { Design } from "../../src/model/Design";
import { type Point, type Segment } from "../../src/model/Geometry";
import { Keys } from "../../src/model/Keys";
import { Menu } from "../../src/model/Menu";
import { Moving, Transforms, type Transform } from "../../src/model/Moving";
import { Pointing } from "../../src/model/Pointing";
import { Readout } from "../../src/model/Readout";
import { Sliding } from "../../src/model/Sliding";
import { States } from "../../src/model/State";
import { Studio } from "../../src/model/Studio";
import { Viewport } from "../../src/model/Viewport";
import { Bench, Dice, Drawing, Seeds } from "./support";

describe("wires as connections", () => {
  const catalog = Bench.catalog();
  const [two, three] = [Bench.part("two"), Bench.part("three")];

  /** Two resistors in line, `R1.n` wired to `R2.p`. */
  const pair = (): Design => {
    const first = Bench.laid(Bench.sheet().design, two.id, [0, 0]);
    const second = Bench.laid(first, two.id, [16, 0]);
    return Bench.sheet(second).wired([[3, 0, 13, 0]]);
  };

  const studioOf = (design: Design): Studio => {
    const studio = new Studio({
      call: () => Promise.reject(new Error("unused")),
      chooseFolder: undefined,
      bytes: () => Promise.resolve(new Float64Array()),
      guardClosing: () => () => undefined,
    });
    studio.store.set({ catalog, tabs: [States.tab("/p", design, new Viewport(1, 0, 0))], active: "/p" });
    return studio;
  };

  const change = (design: Design, names: string[], transform: Transform): Design => {
    const keys = new Set(names.map((name) => `component:${name}`));
    const edited = new Moving(Bench.sheet(design), keys, transform).apply();
    expect(edited).toBeDefined();
    return edited?.design ?? design;
  };

  /** Two wires that only cross at (0,0), each between the pins of two resistors, and a resistor apart. */
  const crossed = (): Design => {
    const places: Point[] = [
      [-9, 0],
      [9, 0],
      [0, -9],
      [0, 9],
      [30, 0],
    ];
    const laid = places.reduce(
      (design, at, place) => Bench.laid(design, two.id, at, place === 2 || place === 3 ? 1 : 0),
      Bench.sheet().design,
    );
    return {
      ...laid,
      wires: [
        [-6, 0, 6, 0],
        [0, -6, 0, 6],
      ],
    };
  };

  it("a removal elsewhere does not weld a crossing that a probe is on", () => {
    const design: Design = { ...crossed(), probes: [{ id: "v", name: "v", measures: "voltage", at: [0, 0] }] };
    const after = Bench.sheet(design).removed(new Set(["component:R5"]));
    expect(after.wires).toEqual(design.wires);
    expect(after.probes).toEqual(design.probes);
    const without = Bench.sheet(design).removed(new Set(["component:R5"]));
    expect(Drawing.nets(Bench.sheet(without))).toEqual(
      Drawing.nets(Bench.sheet(crossed())).filter((net) => !net.includes("R5")),
    );
  });

  it("a crossing is drawn as one only where nothing joins it", () => {
    const bare = Bench.sheet(crossed());
    expect([bare.crossings(), bare.joints()]).toEqual([[[0, 0]], []]);
    const probed: Design = { ...crossed(), probes: [{ id: "v", name: "v", measures: "voltage", at: [0, 0] }] };
    expect(Bench.sheet(probed).crossings()).toEqual([[0, 0]]);
    for (const joined of [
      { ...crossed(), labels: [{ name: "a", at: [0, 0] as const }] },
      { ...crossed(), grounds: [[0, 0] as const] },
    ]) {
      expect([Bench.sheet(joined).crossings(), Bench.sheet(joined).joints()]).toEqual([[], [[0, 0]]]);
    }
  });

  it("a part moved, turned and flipped keeps its connections, the wires square", () => {
    const design = pair();
    const changes: Transform[] = [
      Transforms.shift([0, 8]),
      Transforms.shift([-5, -6]),
      Transforms.turn([16, 0]),
      Transforms.turn([16, 0], 3),
      Transforms.flipAcross([16, 0]),
      Transforms.flipDown([16, 0]),
    ];
    for (const transform of changes) {
      const moved = change(design, ["R2"], transform);
      expect(Drawing.nets(Bench.sheet(moved))).toEqual(Drawing.nets(Bench.sheet(design)));
      expect(Drawing.isSquare(moved)).toBe(true);
    }
  });

  it("a flip top to bottom mirrors the pins about the level line", () => {
    const placed = Bench.laid(Bench.sheet().design, three.id, [0, 0]);
    const flipped = change(placed, ["M1"], Transforms.flipDown([0, 0]));
    expect(
      Bench.sheet(flipped)
        .terminals()
        .map((each) => each.at),
    ).toEqual([
      [2, 3],
      [-2, 0],
      [2, -3],
    ]);
  });

  it("two terminals laid on each other are connected, and stay so when parted", () => {
    const first = Bench.laid(Bench.sheet().design, two.id, [0, 0]);
    const touching = Bench.laid(first, two.id, [6, 0]);
    const nets = new Connectivity(Bench.sheet(touching));
    expect(nets.netOfTerminal("R1.n")).toBe(nets.netOfTerminal("R2.p"));
    const parted = change(touching, ["R2"], Transforms.shift([6, 4]));
    expect(parted.wires.length).toBeGreaterThan(0);
    expect(Drawing.nets(Bench.sheet(parted))).toEqual(Drawing.nets(Bench.sheet(touching)));
  });

  it("a ground on a pin holds its place and grows a wire, and a ground at a wire's end stays", () => {
    const onPin = Bench.sheet(pair()).grounded([-3, 0]).design;
    const led = change(onPin, ["R1"], Transforms.shift([0, 4]));
    expect(led.grounds).toEqual([[-3, 0]]);
    expect(led.wires).toContainEqual([-3, 0, -3, 4]);
    expect(Drawing.nets(Bench.sheet(led))).toEqual(Drawing.nets(Bench.sheet(onPin)));
    const atEnd = Bench.sheet(Bench.sheet(pair()).wired([[-3, 0, -8, 0]])).grounded([-8, 0]).design;
    const moved = change(atEnd, ["R1"], Transforms.shift([0, 4]));
    expect(moved.grounds).toEqual([[-8, 0]]);
    expect(Drawing.nets(Bench.sheet(moved))).toEqual(Drawing.nets(Bench.sheet(atEnd)));
  });

  it("removing a part removes the ends that hang from it", () => {
    const design = pair();
    expect(Bench.sheet(design).removed(new Set(["component:R2"])).wires).toEqual([]);
    const grounded = Bench.sheet(Bench.sheet(design).wired([[8, 0, 8, 6]])).grounded([8, 6]).design;
    const rest = Bench.sheet(grounded).removed(new Set(["component:R2"]));
    expect(rest.wires).toEqual([
      [3, 0, 8, 0],
      [8, 0, 8, 6],
    ]);
  });

  it("removing a piece of wire disconnects there", () => {
    const design = pair();
    const cut = Bench.sheet(design).removed(new Set([Keys.wire([3, 0, 13, 0])]));
    expect(cut.wires).toEqual([]);
    const nets = new Connectivity(Bench.sheet(cut));
    expect(nets.netOfTerminal("R1.n")).not.toBe(nets.netOfTerminal("R2.p"));
  });

  it("a slid piece of wire stays connected, with a stub at each pin", () => {
    const design = pair();
    const slid = new Sliding(Bench.sheet(design), [3, 0, 13, 0], [7, 4]).apply();
    expect(slid?.design.wires).toEqual([
      [3, 0, 3, 4],
      [3, 4, 13, 4],
      [13, 0, 13, 4],
    ]);
    const back = new Sliding(Bench.sheet(slid?.design), [3, 4, 13, 4], [0, -4]).apply();
    expect(back?.design.wires).toEqual(design.wires);
  });

  it("a slide that would join another net is not allowed", () => {
    const first = Bench.laid(pair(), two.id, [8, 8]);
    expect(new Sliding(Bench.sheet(first), [3, 0, 13, 0], [0, 8]).apply()).toBeUndefined();
    const crossed = Bench.sheet(pair()).wired([[0, 5, 20, 5]]);
    expect(new Sliding(Bench.sheet(crossed), [3, 0, 13, 0], [0, 5]).apply()).toBeUndefined();
  });

  it("a route goes around a part and never along or onto another net", () => {
    const sheet = Bench.sheet(Bench.laid(Bench.sheet().design, two.id, [8, 0]));
    const around = sheet.route([0, 0], [16, 0], false);
    expect(Drawing.underBodies(Bench.sheet({ ...sheet.design, wires: around }))).toEqual([]);
    const other = Bench.sheet(Bench.sheet().wired([[4, 0, 12, 0]]));
    const path = other.route([0, 0], [16, 0], false);
    const nets = new Connectivity(Bench.sheet(other.wired(path)));
    expect(nets.netAt([4, 0])).not.toBe(nets.netAt([0, 0]));
  });

  it("each edit of the wires is undone and redone", () => {
    const design = pair();
    const studio = studioOf(design);
    const { editing } = studio;
    const edits = [
      () => {
        editing.select(["component:R2"]);
        editing.shift([0, 8]);
      },
      () => {
        editing.select(["component:R2"]);
        editing.rotate();
      },
      () => {
        editing.select(["component:R2"]);
        editing.flipDown();
      },
      () => {
        editing.slide([3, 0, 13, 0], [0, -4]);
      },
      () => {
        editing.select([Keys.wire([3, 0, 13, 0])]);
        editing.remove();
      },
      () => {
        editing.select(["component:R2"]);
        editing.remove();
      },
    ];
    for (const edit of edits) {
      edit();
      const after = studio.store.tab()?.design;
      expect(after).not.toEqual(design);
      editing.undo();
      expect(studio.store.tab()?.design).toEqual(design);
      editing.redo();
      expect(studio.store.tab()?.design).toEqual(after);
      editing.undo();
    }
  });

  it("a drag on a wire tidies it, a second click starts a wire, and a refused place is not taken", () => {
    const studio = studioOf(Bench.sheet(pair()).wired([[0, 6, 20, 6]]));
    let time = 0;
    const pointing = new Pointing(studio.store, studio.editing, studio.results, () => time);
    const at = (x: number, y: number): Point => [x * 16, y * 16];
    studio.store.set({ tabs: [States.tab("/p", studio.store.tab()?.design ?? pair(), new Viewport(1.6, 0, 0))] });
    const down = (screen: Point): void => {
      pointing.down({ screen, button: 0, control: false, shift: false });
    };
    down(at(8, 0));
    pointing.move(at(8, 3));
    pointing.move(at(8, 6));
    expect(studio.store.get().gesture).toMatchObject({ kind: "slide", by: [0, 3], blocked: true });
    pointing.up(at(8, 6));
    expect(studio.store.tab()?.design.wires).toContainEqual([3, 3, 13, 3]);
    studio.editing.select([]);
    time += 1000;
    down(at(8, 3));
    pointing.up(at(8, 3));
    // A quick second press on the net just taken is a double one, not the start of a wire.
    time += 100;
    down(at(8, 3));
    pointing.up(at(8, 3));
    expect(studio.store.get().tool).toEqual({ kind: "select" });
    time += 401;
    down(at(8, 3));
    pointing.up(at(8, 3));
    expect(studio.store.get().tool).toMatchObject({ kind: "wire", from: [8, 3] });
  });

  it("the bar turns the part in hand and the selection, and is off with neither", () => {
    const studio = studioOf(pair());
    const bar = () => Menu.actions(studio, studio.store.get());
    expect(bar().map((action) => action.enabled)).toEqual([false, false, false, false, false, false]);
    studio.store.set({ tool: { kind: "place", part: "two", turn: 0, mirror: false } });
    bar()[1]?.act();
    expect(studio.store.get().tool).toMatchObject({ kind: "place", turn: 1 });
    bar()[0]?.act();
    expect(studio.store.get().tool).toMatchObject({ kind: "place", turn: 0 });
    studio.store.set({ tool: { kind: "select" } });
    studio.editing.select(["component:R1", "component:R2"]);
    expect(bar().every((action) => action.enabled)).toBe(true);
    bar()[4]?.act();
    expect(studio.store.get().tool.kind).toBe("paste");
    expect(studio.store.get().clipboard).toBeUndefined();
  });

  it("the sheet says which wires are ground and what a probe there reads", () => {
    const design = Bench.sheet(pair()).grounded([-3, 0]).design;
    const probed = Bench.sheet(Bench.sheet(design).wired([[-3, 0, -8, 0]])).probed([-6, 0])?.design ?? design;
    const sheet = Bench.sheet(probed);
    const marks = Readout.wires(sheet, new Set());
    expect(marks.map((mark) => mark.state)).toEqual(["ground", ""]);
    const [probe] = probed.probes;
    expect(probe !== undefined && sheet.isOnGround(probe)).toBe(true);
  });

  /** Nine parts on a lattice, joined at random by routed wires. */
  const scattered = (dice: Dice): Design => {
    let design = Bench.sheet().design;
    for (let place = 0; place < 9; place += 1) {
      const at: Point = [(place % 3) * 14 + dice.below(3), Math.floor(place / 3) * 12 + dice.below(3)];
      const part = dice.below(3) === 0 ? three : two;
      design = Bench.laid(design, part.id, at, dice.below(4), dice.below(2) === 0);
    }
    for (let joins = 0; joins < 8; joins += 1) {
      const terminals = Bench.sheet(design).terminals();
      const [from, to] = [terminals[dice.below(terminals.length)], terminals[dice.below(terminals.length)]];
      if (from === undefined || to === undefined || from === to) {
        continue;
      }
      const sheet = Bench.sheet(design);
      const wired = sheet.wired(sheet.route(from.at, to.at, dice.below(2) === 0));
      const expected = Drawing.joined(sheet, from.id, to.id);
      if (Drawing.nets(Bench.sheet(wired)).join("|") === expected.join("|")) {
        design = wired;
      }
    }
    return design;
  };

  /** The seeds of a random test in runs of twenty, each a test of its own, so that none nears the time limit. */
  const TWENTIES = [0, 20, 40].slice(0, Seeds.count(1, 3));
  const moves = { tried: 0, done: 0 };

  it.each(TWENTIES)("random moves, turns and flips leave the netlist equal, twenty seeds after %i", (first) => {
    for (let seed = first + 1; seed <= first + 20; seed += 1) {
      const dice = new Dice(seed);
      let design = scattered(dice);
      const before = Drawing.nets(Bench.sheet(design));
      for (let step = 0; step < 12; step += 1) {
        const component = design.components[dice.below(design.components.length)];
        if (component === undefined) {
          continue;
        }
        const transforms = [
          Transforms.shift([dice.below(17) - 8, dice.below(17) - 8]),
          Transforms.turn(component.at),
          Transforms.flipAcross(component.at),
          Transforms.flipDown(component.at),
        ];
        const transform = transforms[dice.below(transforms.length)];
        if (transform === undefined || !Drawing.lands(Bench.sheet(design), component, transform)) {
          continue;
        }
        moves.tried += 1;
        const edited = new Moving(Bench.sheet(design), new Set([Keys.component(component)]), transform).apply();
        if (edited !== undefined) {
          moves.done += 1;
          design = edited.design;
        }
        expect(Drawing.nets(Bench.sheet(design))).toEqual(before);
        expect(Drawing.isSquare(design)).toBe(true);
        expect(Drawing.looseEnds(Bench.sheet(design))).toEqual([]);
      }
    }
  });

  it("the random moves made are most of the ones tried", () => {
    console.log(`random moves: ${String(moves.done)} of ${String(moves.tried)} made`);
    expect(moves.done).toBeGreaterThan(moves.tried * 0.9);
  });

  const drags = { done: 0 };

  it.each(TWENTIES)("random drags of random pieces leave the netlist equal, twenty seeds after %i", (first) => {
    for (let seed = first + 1; seed <= first + 20; seed += 1) {
      const dice = new Dice(1000 + seed);
      let design = scattered(dice);
      const before = Drawing.nets(Bench.sheet(design));
      for (let step = 0; step < 25; step += 1) {
        const wire: Segment | undefined = design.wires[dice.below(design.wires.length)];
        if (wire === undefined) {
          continue;
        }
        const edited = new Sliding(Bench.sheet(design), wire, [dice.below(13) - 6, dice.below(13) - 6]).apply();
        if (edited !== undefined) {
          drags.done += 1;
          design = edited.design;
        }
        expect(Drawing.nets(Bench.sheet(design))).toEqual(before);
        expect(Drawing.isSquare(design)).toBe(true);
        expect(Drawing.looseEnds(Bench.sheet(design))).toEqual([]);
      }
    }
  });

  it("the random drags made are many", () => {
    expect(drags.done).toBeGreaterThan(150 * TWENTIES.length);
  });
});
