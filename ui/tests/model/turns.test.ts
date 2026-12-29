/** No turn, flip or move of any part of the catalog joins two nets that were apart, or parts one that was whole. */

import { describe, expect, it } from "vitest";

import { Catalog, type CatalogData, type Part, type SymbolShape } from "../../src/model/Catalog";
import { Connectivity } from "../../src/model/Connectivity";
import { DesignReader, type Component, type Design } from "../../src/model/Design";
import { Geometry, type Point } from "../../src/model/Geometry";
import { Keys } from "../../src/model/Keys";
import { Moving, Transforms, type Transform } from "../../src/model/Moving";
import { Sheet } from "../../src/model/Sheet";
import { Bench, CatalogFiles, Dice, Seeds } from "./support";

const { parts, symbols } = CatalogFiles.read();

/** The catalog as the files of `catalog/` give it: every part with its real pins. */
class Every {
  private static entry(found: (typeof parts)[number]): Part {
    const repeats = "repeats" in found ? found.repeats : undefined;
    return {
      ...Bench.part("two"),
      id: found.id,
      letter: found.letter,
      symbol: found.symbol,
      models: found.models,
      ports: found.ports,
      repeats,
      starts: {},
    };
  }

  private static shape(found: { pins: number[][]; box: number[]; repeat?: { to: number } }): SymbolShape {
    const [left = 0, top = 0, width = 0, height = 0] = found.box;
    return {
      pins: found.pins.map(([x = 0, y = 0]): [number, number] => [x, y]),
      bounds: [left, top, left + width, top + height],
      draw: [],
      repeat: found.repeat,
    };
  }

  public static catalog(): Catalog {
    const shapes = Object.entries(symbols).map(([name, shape]) => [name, Every.shape(shape)] as const);
    const bench = Bench.catalog().data;
    const data: CatalogData = {
      ...bench,
      parts: parts.map((part) => Every.entry(part)),
      symbols: Object.fromEntries(shapes),
    };
    return new Catalog(data);
  }
}

const CATALOG = Every.catalog();

/** What a test asks of a drawing before and after a change. */
class Nets {
  /** The terminals and marks of each net, voltage probes aside: they only look. */
  public static of(sheet: Sheet): string[] {
    const nets = new Connectivity(sheet);
    const found = new Map<string, string[]>();
    const add = (net: string, name: string): void => {
      found.set(net, [...(found.get(net) ?? []), name]);
    };
    for (const [id, net] of nets.terminalNets()) {
      add(net, id);
    }
    for (const at of sheet.design.grounds) {
      add(nets.netAt(at), "ground");
    }
    for (const label of sheet.design.labels) {
      add(nets.netAt(label.at), `label ${label.name}`);
    }
    return [...found.values()].map((names) => [...new Set(names)].sort().join(" ")).sort();
  }

  /** The pairs of terminals of one part that share a net. */
  public static shorts(sheet: Sheet): string[] {
    const nets = new Connectivity(sheet);
    return sheet.design.components.flatMap((component) => {
      const ids = sheet.catalog.terminals(component).map((terminal) => terminal.id);
      return ids.flatMap((one, place) =>
        ids
          .slice(place + 1)
          .flatMap((other) => (nets.netOfTerminal(one) === nets.netOfTerminal(other) ? [`${one} ${other}`] : [])),
      );
    });
  }

  /** The pairs of terminals on one net. */
  public static pairs(sheet: Sheet): Set<string> {
    const nets = new Connectivity(sheet);
    const all = [...nets.terminalNets()];
    return new Set(
      all.flatMap(([one, net]) =>
        all.filter(([other, its]) => one < other && net === its).map(([other]) => `${one} ${other}`),
      ),
    );
  }
}

/** Drawings in the manner a person makes them: parts in rows, straight wires between neighbours, a few routed ones. */
class Table {
  public static part(design: Design, part: Part, at: Point, turn = 0): Design {
    const sheet = new Sheet(design, CATALOG);
    const component = sheet.newComponent(part, at, { turn, mirror: false });
    return { ...design, components: [...design.components, component] };
  }

  /** `design` with a wire, kept only when it shorts no part. */
  private static wired(design: Design, from: Point, to: Point, upright: boolean): Design {
    const sheet = new Sheet(design, CATALOG);
    const made = sheet.wired(sheet.route(from, to, upright));
    const shorts = Nets.shorts(new Sheet(made, CATALOG));
    return shorts.length === 0 ? made : design;
  }

  public static drawing(dice: Dice): Design {
    let design = DesignReader.empty();
    for (let place = 0; place < 9; place += 1) {
      const part = CATALOG.data.parts[dice.below(CATALOG.data.parts.length)] ?? Bench.part("two");
      const turn = dice.below(2) === 0 ? 0 : dice.below(4);
      design = Table.part(design, part, [(place % 3) * 12, Math.floor(place / 3) * 14], turn);
    }
    for (let joins = 0; joins < 12; joins += 1) {
      const terminals = new Sheet(design, CATALOG).terminals();
      const from = terminals[dice.below(terminals.length)];
      const level = terminals.find(
        (each) => each.at[1] === from?.at[1] && Sheet.owner(each.id) !== Sheet.owner(from.id),
      );
      const to = dice.below(3) === 0 ? terminals[dice.below(terminals.length)] : level;
      if (from !== undefined && to !== undefined && Sheet.owner(from.id) !== Sheet.owner(to.id)) {
        design = Table.wired(design, from.at, to.at, dice.below(2) === 0);
      }
    }
    const ends = design.wires.flatMap((wire) => Geometry.ends(wire));
    const pick = ends[dice.below(ends.length)];
    return pick === undefined ? design : { ...design, grounds: [pick] };
  }
}

/** The turns and flips of a selection about its pivot. */
const ORIENTATIONS = [
  (pivot: Point): Transform => Transforms.turn(pivot, 1),
  (pivot: Point): Transform => Transforms.turn(pivot, 3),
  (pivot: Point): Transform => Transforms.flipAcross(pivot),
  (pivot: Point): Transform => Transforms.flipDown(pivot),
];

/** What a test does to a drawing, and what it asks of one part. */
class Hand {
  /** `design` with `keys` changed as `make` says about their pivot; nothing when it is refused. */
  public static moved(
    design: Design,
    keys: ReadonlySet<string>,
    make: (pivot: Point) => Transform,
  ): Design | undefined {
    const sheet = new Sheet(design, CATALOG);
    return new Moving(sheet, keys, make(Transforms.pivot(sheet, keys))).apply()?.design;
  }

  /** Whether no terminal of the part called `name` was joined to anything. */
  public static wasOpen(sheet: Sheet, name: string): boolean {
    const nets = new Connectivity(sheet);
    const component = sheet.design.components.find((each) => each.name === name);
    const own = component === undefined ? [] : sheet.catalog.terminals(component);
    return own.every((terminal) => nets.terminalsOf(nets.netOfTerminal(terminal.id) ?? "").length === 1);
  }
}

describe("a part between two straight wires, turned and flipped", () => {
  /** A part named in the middle of a line of three, its ends wired to the neighbours. */
  const line = (middle: Part): Design => {
    const resistor = CATALOG.part("resistor") ?? Bench.part("two");
    let design = Table.part(DesignReader.empty(), resistor, [0, 0]);
    design = Table.part(design, middle, [12, 0]);
    design = Table.part(design, resistor, [24, 0]);
    return new Sheet(design, CATALOG).wired([
      [3, 0, 9, 0],
      [15, 0, 21, 0],
    ]);
  };
  // A turn knows a part by its pins and the room it takes: one part of each such shape says it for all of them.
  const shapes = new Map(
    CATALOG.data.parts.flatMap((part) => {
      const shape = CATALOG.glyphOf(part);
      const pins = shape?.pins ?? [];
      const straight = pins.length === 2 && pins.every(([x, y]) => y === 0 && Math.abs(x) === 3);
      return straight ? [[JSON.stringify([pins, shape?.bounds]), part] as const] : [];
    }),
  );

  it("keeps every net at each of eight steps, for every shape of part with two ends in a line", () => {
    expect(shapes.size).toBeGreaterThan(3);
    for (const part of shapes.values()) {
      for (const [kind, make] of ORIENTATIONS.entries()) {
        let design = line(part);
        const name = design.components[1]?.name ?? "";
        const nets = Nets.of(new Sheet(design, CATALOG));
        for (let step = 1; step <= 8; step += 1) {
          const next = Hand.moved(design, new Set([`component:${name}`]), make);
          expect(next, `${part.id} kind ${String(kind)} step ${String(step)} is carried out`).toBeDefined();
          design = next ?? design;
          expect(Nets.of(new Sheet(design, CATALOG)), `${part.id} kind ${String(kind)} step ${String(step)}`).toEqual(
            nets,
          );
        }
      }
    }
  });
});

describe("random turns, flips and moves of every part of the catalog", () => {
  it("join no two nets and part none; a move joins only what it lays a terminal on", { timeout: 300_000 }, () => {
    const faults: string[] = [];
    const tally = { turned: 0, turns: 0, shifted: 0, shifts: 0 };
    for (let seed = 1; seed <= Seeds.count(20, 200); seed += 1) {
      const dice = new Dice(seed * 11);
      let design = Table.drawing(dice);
      for (let step = 0; step < 16; step += 1) {
        const chosen = (): string => {
          const found = design.components[dice.below(design.components.length)];
          return found === undefined ? "" : Keys.component(found);
        };
        const keys = new Set(dice.below(4) === 0 ? [chosen(), chosen()] : [chosen()]);
        const kind = dice.below(ORIENTATIONS.length + 2);
        const orientation = ORIENTATIONS[kind];
        const by: Point = [dice.below(13) - 6, dice.below(13) - 6];
        const next = Hand.moved(design, keys, orientation ?? (() => Transforms.shift(by)));
        tally[orientation === undefined ? "shifts" : "turns"] += 1;
        if (next === undefined) {
          continue;
        }
        tally[orientation === undefined ? "shifted" : "turned"] += 1;
        const [before, after] = [new Sheet(design, CATALOG), new Sheet(next, CATALOG)];
        const where = `seed ${String(seed)} step ${String(step)} kind ${String(kind)}`;
        if (orientation !== undefined && Nets.of(after).join("|") !== Nets.of(before).join("|")) {
          faults.push(`${where}: a turn changed the nets`);
        }
        const shorts = Nets.shorts(after).filter((each) => !Nets.shorts(before).includes(each));
        faults.push(...shorts.map((each) => `${where}: shorted ${each}`));
        const now = Nets.pairs(after);
        const lost = [...Nets.pairs(before)].filter((each) => !now.has(each));
        // A part moved onto a wire, both ends open, takes the place of the wire between its ends.
        const series = next.components.some(
          (component: Component) => keys.has(Keys.component(component)) && Hand.wasOpen(before, component.name),
        );
        if (!series) {
          faults.push(...lost.map((each) => `${where}: parted ${each}`));
        }
        design = next;
      }
    }
    console.log(JSON.stringify(tally));
    expect(faults.slice(0, 10)).toEqual([]);
    expect(tally.turned).toBeGreaterThan(tally.turns * 0.6);
    expect(tally.shifted).toBeGreaterThan(tally.shifts * 0.5);
  });
});
