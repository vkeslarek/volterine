import { Catalog, type CatalogData, type Part, type SymbolShape } from "../../src/model/Catalog";
import { Connectivity } from "../../src/model/Connectivity";
import { DesignReader, type Component, type Design } from "../../src/model/Design";
import { Geometry, type Box, type Point, type Segment } from "../../src/model/Geometry";
import type { Transform } from "../../src/model/Moving";
import { Sheet } from "../../src/model/Sheet";
import { WireTypes, type WireType } from "../../src/model/WireTypes";

/** A small catalog of two-terminal parts and one three-terminal part, enough for the geometry of the model. */
export class Bench {
  private static shape(pins: [number, number][], bounds: Box = [-3, -1, 3, 1]): SymbolShape {
    return { pins, bounds, draw: [], repeat: undefined };
  }

  private static entry(id: string, letter: string, ports: string[], common: string[]): Part {
    return {
      id,
      group: "Test",
      title: id,
      letter,
      symbol: ports.length === 2 ? "two" : "three",
      models: ["Model"],
      ports,
      numbered: undefined,
      stacked: false,
      help: undefined,
      sets: {},
      repeats: undefined,
      starts: {},
      common,
      waveform: undefined,
      waveformStarts: {},
      caption: [],
      hasWaveform: false,
      constant: false,
      turn: 0,
      signal: undefined,
    };
  }

  private static electrical(): WireType {
    return {
      id: "electrical",
      title: "Electrical",
      natures: ["Electrical"],
      rank: 1,
      joins: ["electrical"],
      drivers: "any",
      terminal: "circle",
      line: "wire-electrical",
      linePercent: 100,
      terminalPixels: 0,
      label: "accent",
      probe: { letter: "V", token: "ana", unit: "V", current: true },
      constant: undefined,
      converters: {},
    };
  }

  public static catalog(): Catalog {
    const data: CatalogData = {
      groups: ["Test"],
      parts: [
        Bench.entry("two", "R", ["p", "n"], ["r"]),
        Bench.entry("three", "M", ["d", "g", "s"], []),
        { ...Bench.entry("source", "V", ["p", "n"], []), symbol: "two", hasWaveform: true, signal: "V" },
      ],
      symbols: {
        two: Bench.shape([
          [-3, 0],
          [3, 0],
        ]),
        three: Bench.shape(
          [
            [2, -3],
            [-2, 0],
            [2, 3],
          ],
          [-2, -3, 2, 3],
        ),
      },
      modules: {},
      waveforms: { models: [], starts: {}, captions: {} },
      supplies: [],
      modelStarts: {},
      wireTypes: new WireTypes("electrical", [Bench.electrical()]),
      keptNames: { words: ["out"], everywhere: ["v"], parts: ["PI"] },
    };
    return new Catalog(data);
  }

  public static part(id: string): Part {
    const found = Bench.catalog().part(id);
    if (found === undefined) {
      throw new Error(`the bench has no part ${id}`);
    }
    return found;
  }

  public static sheet(design: Design = DesignReader.empty()): Sheet {
    return new Sheet(design, Bench.catalog());
  }

  /** `design` with a part laid on it, which must be taken. */
  public static laid(design: Design, id: string, at: Point, turn = 0, mirror = false): Design {
    const edited = Bench.sheet(design).place(Bench.part(id), at, { turn, mirror });
    if (edited === undefined) {
      throw new Error(`the same ${id} lies at ${String(at)} already`);
    }
    return edited.design;
  }
}

/** Numbers that look random and repeat with their seed. */
export class Dice {
  private state: number;

  public constructor(seed: number) {
    this.state = seed;
  }

  public below(limit: number): number {
    this.state = (this.state * 48271) % 2147483647;
    return Math.floor((this.state / 2147483647) * limit);
  }
}

/**
 * How much a random test draws: a few seeds in every run, all of them in a run of proofs (`npm run proofs`). A fault
 * of the kind these tests look for shows in more than half of the seeds, so a few find it.
 */
export class Seeds {
  public static count(everyday: number, proof: number): number {
    return process.env["VOLTERINE_PROOFS"] === "1" ? proof : everyday;
  }
}

/** What a test reads off a drawing. */
export class Drawing {
  /** The terminals of each net, in one order. */
  public static nets(sheet: Sheet): string[] {
    const nets = new Map<string, string[]>();
    for (const [id, net] of new Connectivity(sheet).terminalNets()) {
      nets.set(net, [...(nets.get(net) ?? []), id]);
    }
    return [...nets.values()].map((ids) => ids.sort().join(" ")).sort();
  }

  /** The nets as they would be with those of two terminals joined. */
  public static joined(sheet: Sheet, one: string, other: string): string[] {
    const nets = Drawing.nets(sheet).map((net) => net.split(" "));
    const merged = nets.filter((net) => net.includes(one) || net.includes(other)).flat();
    const rest = nets.filter((net) => !net.includes(one) && !net.includes(other));
    return [...rest, merged].map((ids) => ids.sort().join(" ")).sort();
  }

  /** The ends of wire where one wire stops and nothing else is. */
  public static looseEnds(sheet: Sheet): Point[] {
    const held = new Set(
      [...sheet.terminals().map((terminal) => terminal.at), ...sheet.markPoints()].map((at) => Geometry.key(at)),
    );
    const { wires } = sheet.design;
    return wires
      .flatMap((wire) => Geometry.ends(wire))
      .filter((end) => !held.has(Geometry.key(end)) && wires.filter((wire) => Geometry.liesOn(wire, end)).length === 1);
  }

  public static isSquare(design: Design): boolean {
    return design.wires.every((wire) => (wire[0] === wire[2] || wire[1] === wire[3]) && wire.every(Number.isInteger));
  }

  /** The wires that run through the inside of a part. */
  public static underBodies(sheet: Sheet): Segment[] {
    const boxes = sheet.design.components.map((component) => sheet.catalog.bounds(component));
    return sheet.design.wires.filter(([x1, y1, x2, y2]) =>
      boxes.some(([left, top, right, bottom]) =>
        y1 === y2
          ? y1 > top && y1 < bottom && Math.min(x2, right) - Math.max(x1, left) > 0
          : x1 > left && x1 < right && Math.min(y2, bottom) - Math.max(y1, top) > 0,
      ),
    );
  }

  /** Whether a part moved by `transform` comes to rest on nothing: no other part near, no wire or pin under a pin. */
  public static lands(sheet: Sheet, component: Component, transform: Transform): boolean {
    const moved = { ...component, at: transform.point(component.at), ...transform.orientation(component) };
    const [left, top, right, bottom] = sheet.catalog.bounds(moved);
    const others = sheet.design.components.filter((other) => other !== component);
    const near = others.some((other) => {
      const box = sheet.catalog.bounds(other);
      return left - 2 < box[2] && right + 2 > box[0] && top - 2 < box[3] && bottom + 2 > box[1];
    });
    const rest = new Sheet({ ...sheet.design, components: others }, sheet.catalog);
    const pins = rest.terminals().map((terminal) => terminal.at);
    const touches = sheet.catalog
      .terminals(moved)
      .some(
        (terminal) =>
          pins.some((pin) => Geometry.same(pin, terminal.at)) ||
          sheet.design.wires.some((wire) => Geometry.liesOn(wire, terminal.at)),
      );
    return !near && !touches;
  }
}

/** A part as a file of `catalog/palette/` writes it. */
interface WrittenPart {
  readonly id: string;
  readonly letter: string;
  readonly symbol: string;
  readonly models: string[];
  readonly ports: string[];
  readonly repeats?: Part["repeats"];
}

/** A symbol as a file of `catalog/symbols/` writes it. */
interface WrittenSymbol {
  readonly pins: number[][];
  readonly box: number[];
  /** Its strokes: a kind, then what it takes. */
  readonly draw: (string | number)[][];
  readonly repeat?: { to: number };
}

/** The files of `catalog/`, read by the test runner. */
export class CatalogFiles {
  /** Every part and every symbol of the catalog. */
  public static read(): { parts: WrittenPart[]; symbols: Record<string, WrittenSymbol> } {
    const palette = import.meta.glob<{ parts: WrittenPart[] }>("../../../catalog/palette/*.json", {
      eager: true,
      import: "default",
    });
    const drawn = import.meta.glob<Record<string, WrittenSymbol>>("../../../catalog/symbols/*.json", {
      eager: true,
      import: "default",
    });
    return {
      parts: Object.values(palette).flatMap((file) => file.parts),
      symbols: Object.fromEntries(Object.values(drawn).flatMap((file) => Object.entries(file))),
    };
  }
}
