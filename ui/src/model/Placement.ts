/**
 * Where the values of an operating point are written: a voltage along its net's wires or beside its terminals, a current
 * beside its part. A value never covers a symbol, a wire, a text or another value; one with no free place is not placed.
 */

import { Connectivity } from "./Connectivity";
import { Cover } from "./Cover";
import type { Component } from "./Design";
import type { Box, Point, Segment } from "./Geometry";
import { PartText, type Line } from "./PartText";
import type { Sheet } from "./Sheet";

/** The width of a letter of the sheet's text, and of a letter of a value's, in grid steps. */
const LETTER = 0.57;
const SMALL = 0.51;
/** How far a voltage keeps from the wires of other nets. */
const APART = 0.45;
/** How many of a net's wires and terminals are tried. */
const TRIES = 12;
/** Where along a wire a voltage is tried, as shares of its length. */
const SHARES = [0.5, 0.25, 0.75, 0.1, 0.9, 0.35, 0.65, 0, 1] as const;
/** How much farther from its wire or terminal a voltage goes when nothing nearer is free. */
const FARTHER = [0, 1.1] as const;

/** Where the text of a value begins, on its baseline. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** The places of one sheet's values; each one taken is covered for those after it. */
export class Placement {
  /** The drawing. */
  private readonly sheet: Sheet;
  /** What is drawn. */
  private readonly cover = new Cover();

  /** The wires and the places of the terminals of each net, read once. */
  private readonly wires = new Map<string, Segment[]>();
  private readonly pins = new Map<string, Point[]>();

  /** The places of `sheet`. */
  public constructor(sheet: Sheet) {
    this.sheet = sheet;
    this.coverParts();
    this.coverWiring();
    this.group();
  }

  /** A place for the voltage of `net`, written as `text`. */
  public voltage(net: string, text: string): Spot | undefined {
    const wide = text.length * SMALL;
    const wires = [...(this.wires.get(net) ?? [])]
      .sort((left, right) => Placement.weight(right) - Placement.weight(left))
      .slice(0, TRIES);
    const spots = FARTHER.flatMap((farther) => [
      ...wires.flatMap((wire) => Placement.beside(wire, wide, farther)),
      ...(this.pins.get(net) ?? []).slice(0, TRIES).flatMap(([x, y]) => [
        { x: x + 0.3 + farther, y: y - 0.4 - farther },
        { x: x - 0.3 - farther - wide, y: y - 0.4 - farther },
        { x: x + 0.3 + farther, y: y + 1 + farther },
        { x: x - 0.3 - farther - wide, y: y + 1 + farther },
      ]),
    ]);
    return this.take(spots, wide, net);
  }

  /** A place for the current of `component`, written as `text`. */
  public current(component: Component, text: string): Spot | undefined {
    const [left, top, right, bottom] = this.sheet.catalog.bounds(component);
    const wide = text.length * SMALL;
    const centre = (left + right - wide) / 2;
    const middle = (top + bottom) / 2;
    const after = right + 0.35;
    const before = left - 0.35 - wide;
    const lying = [
      { x: centre, y: bottom + 1.95 },
      { x: centre, y: top - 1.35 },
      { x: after, y: middle + 0.3 },
      { x: before, y: middle + 0.3 },
    ];
    const standing = [
      { x: after, y: middle + 1.95 },
      { x: before, y: middle + 0.3 },
      { x: after, y: middle - 1.15 },
      { x: before, y: middle + 1.4 },
      { x: before, y: middle - 0.8 },
      { x: centre, y: bottom + 1 },
      { x: centre, y: top - 0.35 },
    ];
    return this.take(right - left >= bottom - top ? lying : standing, wide);
  }

  /** What a value written as `text` at `spot` covers. */
  public static written({ x, y }: Spot, text: string): Box {
    return [x, y - 0.66, x + text.length * SMALL, y + 0.18];
  }

  /** The first of `spots` that is free, which it covers. */
  private take(spots: readonly Spot[], wide: number, net?: string): Spot | undefined {
    const box = ({ x, y }: Spot): Box => [x, y - 0.66, x + wide, y + 0.18];
    const found = spots.find((spot) => this.cover.free(box(spot), net, net === undefined ? 0 : APART));
    if (found !== undefined) {
      const [left, top, right, bottom] = box(found);
      this.cover.add([left - 0.25, top - 0.05, right + 0.25, bottom + 0.05]);
    }
    return found;
  }

  /** Groups the wires and terminals by their nets. */
  private group(): void {
    const nets = Connectivity.of(this.sheet);
    for (const wire of this.sheet.design.wires) {
      Placement.put(this.wires, nets.netOfWire(wire), wire);
    }
    for (const terminal of this.sheet.terminals()) {
      Placement.put(this.pins, nets.netOfTerminal(terminal.id) ?? "", terminal.at);
    }
  }

  /** Adds `item` to the list of `key`. */
  private static put<Item>(lists: Map<string, Item[]>, key: string, item: Item): void {
    const list = lists.get(key);
    if (list === undefined) {
      lists.set(key, [item]);
    } else {
      list.push(item);
    }
  }

  /** Covers the symbols with their names and values. */
  private coverParts(): void {
    const { catalog, design } = this.sheet;
    for (const component of design.components) {
      this.cover.add(catalog.bounds(component));
      const { name, values } = PartText.of(component, catalog);
      for (const line of [name, ...values]) {
        this.cover.add(Placement.lettered(line));
      }
    }
  }

  /** Covers the wires, grounds, labels and probes. */
  private coverWiring(): void {
    const nets = Connectivity.of(this.sheet);
    const { design } = this.sheet;
    for (const wire of design.wires) {
      const [x1, y1, x2, y2] = wire;
      const box: Box = [
        Math.min(x1, x2) - 0.15,
        Math.min(y1, y2) - 0.15,
        Math.max(x1, x2) + 0.15,
        Math.max(y1, y2) + 0.15,
      ];
      this.cover.add(box, nets.netOfWire(wire));
    }
    for (const ground of design.grounds) {
      this.cover.add(this.sheet.groundExtent(ground));
    }
    for (const label of design.labels) {
      this.cover.add(this.sheet.labelExtent(label));
    }
    for (const probe of design.probes) {
      const at = this.sheet.probeAt(probe);
      for (const box of this.sheet.probeExtent(probe)) {
        this.cover.add(box);
      }
      if (at !== undefined) {
        this.cover.add([at[0], at[1] - 0.9, at[0] + 0.7, at[1]]);
      }
    }
  }

  /** What a line of text covers. */
  private static lettered({ x, y, middle, text }: Line): Box {
    const wide = text.length * LETTER;
    const left = middle ? x - wide / 2 : x;
    return [left, y - 0.75, left + wide, y + 0.2];
  }

  /** How good a wire is for a value: its length, a level one first. */
  private static weight([x1, y1, x2, y2]: Segment): number {
    const length = Math.abs(x2 - x1) + Math.abs(y2 - y1);
    return y1 === y2 ? length * 2 : length;
  }

  /** The places over and under a level wire, or right and left of an upright one. */
  private static beside([x1, y1, x2, y2]: Segment, wide: number, farther: number): Spot[] {
    return SHARES.flatMap((share) => {
      const x = x1 + (x2 - x1) * share;
      const y = y1 + (y2 - y1) * share;
      return y1 === y2
        ? [
            { x: x - wide / 2, y: y - 0.4 - farther },
            { x: x - wide / 2, y: y + 0.95 + farther },
          ]
        : [
            { x: x + 0.35 + farther, y: y + 0.25 },
            { x: x - 0.35 - farther - wide, y: y + 0.25 },
          ];
    });
  }
}
