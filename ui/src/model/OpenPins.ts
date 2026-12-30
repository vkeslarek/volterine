/**
 * What a pin with nothing on it says: by its form whether it takes a value or gives one, by its colour the type of its
 * wire. A pin whose type has no direction is an open dot.
 */

import type { Issue } from "./Answers";
import type { Catalog, Terminal } from "./Catalog";
import type { Component } from "./Design";
import { Geometry, type Point } from "./Geometry";
import { SegmentIndex } from "./Connectivity";
import type { Sheet } from "./Sheet";
import type { WireTypes } from "./WireTypes";

/** The mark of one open pin. */
export interface OpenPin {
  readonly id: string;
  readonly at: Point;
  /** `dot` for a pin without a direction. */
  readonly form: "in" | "out" | "dot";
  /** The degrees an arrowhead points, from the right: into the part for an input, away from it for an output. */
  readonly pointing: number;
  /** The id of its wire type. */
  readonly wireType: string;
  /** The bits its wire carries. */
  readonly width: number;
  /** What it is, in words. */
  readonly words: string;
  /** Whether a problem of the drawing is at it. */
  readonly faulty: boolean;
}

/** Reading open pins. */
export class OpenPins {
  /** The mark of `terminal`, with `faulty` when a problem is at it. */
  public static mark(terminal: Terminal, types: WireTypes, faulty = false): OpenPin {
    const { id, shown, at, wireType, drives, pointing, width } = terminal;
    const type = types.of(wireType);
    const form = type?.drivers === "one" ? (drives ? "out" : "in") : "dot";
    const kind = `${(type?.title ?? wireType).toLowerCase()}${width > 1 ? ` bus of ${String(width)}` : ""}`;
    const way = form === "dot" ? "" : `, ${form === "in" ? "input" : "output"}`;
    return { id, at, form, pointing, wireType, width, words: `${shown}: ${kind}${way}`, faulty };
  }

  /**
   * The points of `sheet` where a pin is wired: a wire, another pin or a ground is there, or a label whose name is met
   * somewhere by two of these. A probe wires nothing, and neither does a label alone.
   */
  public static wired(sheet: Sheet): ReadonlySet<string> {
    const { design } = sheet;
    const index = new SegmentIndex(design.wires);
    const pins = sheet.terminals().map((terminal) => terminal.at);
    const there = new Map<string, number>();
    for (const at of [...pins, ...design.grounds]) {
      there.set(Geometry.key(at), (there.get(Geometry.key(at)) ?? 0) + 1);
    }
    const met = (at: Point) => (there.get(Geometry.key(at)) ?? 0) + index.through(at).length;
    const named = new Map<string, number>();
    const places = new Set<string>();
    for (const { name, at } of design.labels) {
      // One point holds its pins and wires once, however many labels of a name stand on it.
      const place = `${name} ${Geometry.key(at)}`;
      if (!places.has(place)) {
        places.add(place);
        named.set(name, (named.get(name) ?? 0) + met(at));
      }
    }
    const wired = new Set(pins.filter((at) => met(at) >= 2).map((at) => Geometry.key(at)));
    for (const { name, at } of design.labels) {
      if ((named.get(name) ?? 0) >= 2) {
        wired.add(Geometry.key(at));
      }
    }
    return wired;
  }

  /**
   * The open terminal of `sheet` that a ground or a supply put down at `at` takes: the nearest one a step away at most,
   * under, over or beside; nothing when there is none, or when `at` is on a wire, a terminal or a mark already.
   */
  public static caught(sheet: Sheet, at: Point): Point | undefined {
    if (sheet.isJoint(at)) {
      return undefined;
    }
    const wired = OpenPins.wired(sheet);
    const open = sheet.terminals().map((terminal) => terminal.at);
    const away = (pin: Point) => Math.abs(pin[0] - at[0]) + Math.abs(pin[1] - at[1]);
    const near = open.filter((pin) => away(pin) <= 1 && !wired.has(Geometry.key(pin)));
    return near.sort((one, other) => away(one) - away(other))[0];
  }

  /**
   * What each part of `sheet` has at its pins, by identity: a letter for each, `-` wired, `o` open and `f` open with a
   * problem at it. A part whose letters are as before has its marks as before.
   */
  public static states(sheet: Sheet, issues: readonly Issue[] = []): ReadonlyMap<string, string> {
    const wired = OpenPins.wired(sheet);
    const faults = new Set(issues.flatMap((issue) => (issue.at === undefined ? [] : [Geometry.key(issue.at)])));
    const letter = ({ at }: Terminal) => {
      const key = Geometry.key(at);
      return wired.has(key) ? "-" : faults.has(key) ? "f" : "o";
    };
    return new Map(
      sheet.design.components.map((each) => [each.id, sheet.catalog.terminals(each).map(letter).join("")]),
    );
  }

  /** The marks of the pins of `component` that `state`, as {@link OpenPins.states} wrote it, says are open. */
  public static part(component: Component, catalog: Catalog, state: string): OpenPin[] {
    const types = catalog.data.wireTypes;
    return catalog
      .terminals(component)
      .flatMap((terminal, place) =>
        state[place] === "-" ? [] : [OpenPins.mark(terminal, types, state[place] === "f")],
      );
  }

  /** The marks of all the open pins of `sheet`. */
  public static of(sheet: Sheet, issues: readonly Issue[] = []): OpenPin[] {
    const states = OpenPins.states(sheet, issues);
    return sheet.design.components.flatMap((each) => OpenPins.part(each, sheet.catalog, states.get(each.id) ?? ""));
  }
}
