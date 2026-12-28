/** Where wires run over parts: what a redrawn path is judged by. */

import type { Catalog } from "./Catalog";
import type { Component } from "./Design";
import { Geometry, type Box, type Point, type Segment } from "./Geometry";

/** A terminal that moved, with the way its lead points into its part. */
export interface Inlet {
  readonly at: Point;
  readonly inward: Point;
}

/** The bodies of some components. */
export class Intrusions {
  /** The rectangle of each. */
  private readonly boxes: readonly Box[];

  /** The bodies of `components`. */
  public constructor(catalog: Catalog, components: readonly Component[]) {
    this.boxes = components.map((component) => catalog.bounds(component));
  }

  /** How many times one of `wires` runs through a body. */
  public count(wires: readonly Segment[]): number {
    return wires.reduce((sum, wire) => sum + this.boxes.filter((box) => Geometry.crosses(wire, box)).length, 0);
  }

  /** How many of `wires` leave one of `inlets` back along its own lead. */
  public static inward(wires: readonly Segment[], inlets: readonly Inlet[]): number {
    return inlets.filter(({ at, inward }) =>
      wires.some((wire) => {
        const ends = Geometry.ends(wire);
        const step = Geometry.add(at, inward);
        return ends.some((end) => Geometry.same(end, at)) && Geometry.liesOn(wire, step);
      }),
    ).length;
  }
}
