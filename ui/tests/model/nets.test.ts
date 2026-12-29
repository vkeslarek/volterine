/** Random drawings and the nets the front end reads in them; the core is held to the same file (SE-15). */

import { readFileSync, writeFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { Catalog, type CatalogData } from "../../src/model/Catalog";
import { Connectivity } from "../../src/model/Connectivity";
import { DesignReader, type Component, type Design, type Label, type Probe } from "../../src/model/Design";
import { Geometry, type Point, type Segment } from "../../src/model/Geometry";
import { Sheet } from "../../src/model/Sheet";
import { WireSet } from "../../src/model/Wires";
import { Bench, Dice } from "./support";

/** The cases both halves read. `VOLTERINE_WRITE_CASES=1 npm test` writes them again. */
const CASES = new URL("../../../crates/core/tests/designs/nets.json", import.meta.url);

/** How many drawings the file holds. */
const COUNT = 150;

/** The nets of one drawing as both halves tell them: ids and places, never a name one half made up. */
interface Told {
  readonly design: Design;
  readonly nets: readonly { terminals: string[]; wires: number[]; name: string }[];
  readonly probes: Record<string, string[] | null>;
}

/** Drawings with crossings, and marks and probes anywhere. */
class Drawings {
  private readonly dice: Dice;

  public constructor(seed: number) {
    this.dice = new Dice(seed);
  }

  /** The resistor of the core's catalog, as far as its pins go. */
  public static catalog(): Catalog {
    const data: CatalogData = Bench.catalog().data;
    const part = data.parts.find((each) => each.id === "two");
    if (part === undefined) {
      throw new Error("the bench has no two-terminal part");
    }
    return new Catalog({ ...data, parts: [{ ...part, id: "resistor" }] });
  }

  /** A place on the coarse grid that terminals, wire ends and crossings share. */
  private place(): Point {
    return [3 * this.dice.below(5), 3 * this.dice.below(5)];
  }

  private times<Made>(count: number, make: (place: number) => Made): Made[] {
    return Array.from({ length: count }, (_, place) => make(place));
  }

  private wire(): Segment {
    const [from, line] = this.place();
    const to = from + 3 * (1 + this.dice.below(3)) * (from > 6 ? -1 : 1);
    return this.dice.below(2) === 0
      ? Geometry.segment([from, line], [to, line])
      : Geometry.segment([line, from], [line, to]);
  }

  /** A level wire and an upright one that cross, so that no drawing lacks the case. */
  private cross(): Segment[] {
    const line = (): number => 3 * (1 + this.dice.below(3));
    const [across, down] = [line(), line()];
    return [
      [0, down, 12, down],
      [across, 0, across, 12],
    ];
  }

  private component(place: number): Component {
    return {
      id: "",
      name: `R${String(place + 1)}`,
      part: "resistor",
      model: "Resistor",
      at: this.place(),
      turn: this.dice.below(4),
      mirror: this.dice.below(2) === 1,
      params: {},
    };
  }

  /** A point for a mark: on a crossing as often as anywhere else, when there is one. */
  private mark(crossings: readonly Point[]): Point {
    const crossing = crossings[this.dice.below(crossings.length + 1)];
    return crossing !== undefined && this.dice.below(2) === 0 ? crossing : this.place();
  }

  public drawing(): Design {
    const wires = [...this.cross(), ...this.times(1 + this.dice.below(5), () => this.wire())];
    const components = this.times(1 + this.dice.below(3), (place) => this.component(place));
    const crossings = WireSet.crossings(wires);
    const labels = this.times(this.dice.below(3), (): Label => {
      return { name: this.dice.below(2) === 0 ? "a" : "b", at: this.mark(crossings) };
    });
    const grounds = this.times(this.dice.below(3), () => this.mark(crossings));
    const probes = this.times(2 + this.dice.below(4), (place): Probe => {
      return { id: "", name: `v${String(place)}`, measures: "voltage", at: this.mark(crossings) };
    });
    return { ...DesignReader.empty(), components, wires, grounds, labels, probes };
  }
}

/** What the front end reads in a drawing. */
class Reading {
  public static of(design: Design): Told {
    const sheet = new Sheet(design, Drawings.catalog());
    const nets = new Connectivity(sheet);
    const roots = [...new Set(nets.terminalNets().values())];
    const told = roots.map((net) => ({
      terminals: nets.terminalsOf(net).sort(),
      wires: design.wires.flatMap((wire, place) => (nets.netOfWire(wire) === net ? [place] : [])),
      name: nets.isGround(net) ? "gnd" : (design.labels.find((label) => nets.netAt(label.at) === net)?.name ?? ""),
    }));
    const probes = design.probes.map((probe) => {
      const terminals = probe.at === undefined ? [] : nets.terminalsOf(nets.netAt(probe.at)).sort();
      return [probe.name, terminals.length === 0 ? null : terminals] as const;
    });
    return { design, nets: told, probes: Object.fromEntries(probes) };
  }

  /** The drawings of the file: as drawn at random, and every other one with its wires in the form the editor keeps. */
  public static all(): Told[] {
    return Array.from({ length: COUNT }, (_, place) => {
      const drawn = new Drawings(place * 7919 + 1).drawing();
      return Reading.of(place % 2 === 0 ? drawn : new Sheet(drawn, Drawings.catalog()).normal(drawn));
    });
  }
}

describe("the nets of random drawings", () => {
  const cases = Reading.all();

  it("are those the core is held to", () => {
    const text = `[\n${cases.map((each) => JSON.stringify(each)).join(",\n")}\n]\n`;
    if (process.env["VOLTERINE_WRITE_CASES"] === "1") {
      writeFileSync(CASES, text);
    }
    expect(readFileSync(CASES, "utf8")).toBe(text);
  });

  it("have probes, labels, grounds and terminals on bare crossings of wires", () => {
    const met = (points: (design: Design) => readonly Point[]): number =>
      cases.reduce((sum, { design }) => {
        const crossings = new Set(WireSet.crossings(design.wires).map((at) => Geometry.key(at)));
        return sum + points(design).filter((at) => crossings.has(Geometry.key(at))).length;
      }, 0);
    expect(
      met((design) => design.probes.flatMap((probe) => (probe.at === undefined ? [] : [probe.at]))),
    ).toBeGreaterThan(50);
    expect(met((design) => design.labels.map((label) => label.at))).toBeGreaterThan(10);
    expect(met((design) => design.grounds)).toBeGreaterThan(10);
    expect(
      met((design) => new Sheet(design, Drawings.catalog()).terminals().map((terminal) => terminal.at)),
    ).toBeGreaterThan(10);
  });
});
