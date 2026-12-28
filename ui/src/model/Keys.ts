/** The names by which elements of a sheet are selected. Wires, grounds and labels are named by their place. */

import type { Component, Label, Probe } from "./Design";
import { Geometry, type Point, type Segment } from "./Geometry";

/** A set of selected elements. */
export type Selection = ReadonlySet<string>;

/** The key of each kind of element. */
export class Keys {
  /** Of a component. */
  public static component(component: Component): string {
    return `component:${component.name}`;
  }

  /** The wire a key names, when it names one. */
  public static wireOf(key: string): Segment | undefined {
    const [kind, numbers = ""] = key.split(":");
    const [x1, y1, x2, y2] = numbers.split(",").map(Number);
    if (kind !== "wire" || x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) {
      return undefined;
    }
    return [x1, y1, x2, y2];
  }

  /** Of a wire. */
  public static wire(wire: Segment): string {
    return `wire:${wire.join(",")}`;
  }

  /** Of a ground. */
  public static ground(at: Point): string {
    return `ground:${Geometry.key(at)}`;
  }

  /** Of a label. */
  public static label(label: Label): string {
    return `label:${label.name}:${Geometry.key(label.at)}`;
  }

  /** Of a probe. */
  public static probe(probe: Probe): string {
    return `probe:${probe.name}`;
  }
}
