/** Moving, turning and mirroring a selection: wires stay straight and stay joined to what moved. */

import type { Component, Design } from "./Design";
import { Geometry, type Orientation, type Point, type Segment } from "./Geometry";
import { Keys, type Selection } from "./Keys";
import { Sheet, type Edited } from "./Sheet";
import { WireRoute } from "./Wires";

/** A change of place: where each point goes and how a symbol's turn and mirror change. */
export interface Transform {
  readonly point: (at: Point) => Point;
  readonly orientation: (of: Orientation) => Orientation;
}

/** The changes of place a selection may take. */
export class Transforms {
  /** A shift by `by`. */
  public static shift(by: Point): Transform {
    return {
      point: (at) => Geometry.add(at, by),
      orientation: (of) => ({ turn: of.turn, mirror: of.mirror }),
    };
  }

  /** A quarter turn clockwise about `pivot`. */
  public static turn(pivot: Point): Transform {
    return {
      point: (at) => Geometry.turned(at, 1, pivot),
      orientation: (of) => ({ turn: (of.turn + 1) % 4, mirror: of.mirror }),
    };
  }

  /** A mirroring left to right about the upright line through `pivot`. */
  public static mirror(pivot: Point): Transform {
    return {
      point: (at) => Geometry.mirrored(at, pivot[0]),
      orientation: (of) => ({ turn: (4 - of.turn) % 4, mirror: !of.mirror }),
    };
  }

  /** The point a selection turns about: the middle of what it holds, on the grid. */
  public static pivot(sheet: Sheet, selection: Selection): Point {
    const chosen = sheet.design.components.filter((component) => selection.has(Keys.component(component)));
    const [only] = chosen;
    if (chosen.length === 1 && only !== undefined && selection.size === 1) {
      return only.at;
    }
    const boxes = [
      ...chosen.map((component) => sheet.catalog.bounds(component)),
      ...sheet.design.wires
        .filter((wire) => selection.has(Keys.wire(wire)))
        .map((wire) => Geometry.box(...Geometry.ends(wire))),
    ];
    const box = Geometry.union(boxes) ?? [0, 0, 0, 0];
    return Geometry.snap((box[0] + box[2]) / 2, (box[1] + box[3]) / 2);
  }
}

/** What a move changes. */
export class Moving {
  /** The sheet before. */
  private readonly sheet: Sheet;
  /** What moves. */
  private readonly selection: Selection;
  /** How it moves. */
  private readonly transform: Transform;
  /** The places of the terminals and labels that move. */
  private readonly moved: ReadonlySet<string>;

  /** A move of `selection` by `transform`. */
  public constructor(sheet: Sheet, selection: Selection, transform: Transform) {
    this.sheet = sheet;
    this.selection = selection;
    this.transform = transform;
    this.moved = new Set(
      [
        ...sheet.design.components
          .filter((component) => selection.has(Keys.component(component)))
          .flatMap((component) => sheet.catalog.terminals(component).map((terminal) => terminal.at)),
        ...sheet.design.labels.filter((label) => selection.has(Keys.label(label))).map((label) => label.at),
      ].map((point) => Geometry.key(point)),
    );
  }

  /** The design after the move, with the keys of what was selected at their new places. */
  public apply(): Edited {
    const design = this.sheet.design;
    const components = design.components.map((component) => this.component(component));
    const wires = [...design.wires.flatMap((wire) => this.wire(wire)), ...this.bridges()];
    const grounds = design.grounds.map((ground) => this.mark(ground, this.selection.has(Keys.ground(ground))));
    const labels = design.labels.map((label) => ({
      ...label,
      at: this.mark(label.at, this.selection.has(Keys.label(label))),
    }));
    const probes = design.probes.map((probe) =>
      probe.at === undefined ? probe : { ...probe, at: this.mark(probe.at, this.selection.has(Keys.probe(probe))) },
    );
    const moved: Design = { ...design, components, wires, grounds, labels, probes };
    return { design: this.sheet.normal(moved), keys: this.keys(components, grounds, labels) };
  }

  /** A component, moved when it is selected. */
  private component(component: Component): Component {
    if (!this.selection.has(Keys.component(component))) {
      return component;
    }
    const orientation = this.transform.orientation(component);
    return { ...component, at: this.transform.point(component.at), ...orientation };
  }

  /** Whether the end at `point` of a wire moves. */
  private endMoves(wire: Segment, point: Point): boolean {
    return this.selection.has(Keys.wire(wire)) || this.moved.has(Geometry.key(point));
  }

  /** What a wire becomes: itself, itself moved, or an L from the end that stays. */
  private wire(wire: Segment): Segment[] {
    const [start, end] = Geometry.ends(wire);
    const [startMoves, endMoves] = [this.endMoves(wire, start), this.endMoves(wire, end)];
    if (!startMoves && !endMoves) {
      return [wire];
    }
    if (startMoves && endMoves) {
      return [Geometry.segment(this.transform.point(start), this.transform.point(end))];
    }
    const [fixed, leaving] = startMoves ? [end, start] : [start, end];
    const upright = wire[0] === wire[2];
    return WireRoute.legs(fixed, this.transform.point(leaving), upright);
  }

  /** A wire from each terminal that stays to a moved terminal that touched it. */
  private bridges(): Segment[] {
    const staying = this.sheet.design.components
      .filter((component) => !this.selection.has(Keys.component(component)))
      .flatMap((component) => this.sheet.catalog.terminals(component));
    const wired = new Set(
      this.sheet.design.wires.flatMap((wire) => Geometry.ends(wire).map((end) => Geometry.key(end))),
    );
    return staying
      .filter((terminal) => this.moved.has(Geometry.key(terminal.at)) && !wired.has(Geometry.key(terminal.at)))
      .flatMap((terminal) => WireRoute.legs(terminal.at, this.transform.point(terminal.at), false));
  }

  /** A ground, label or probe: moved when selected or when it sits on a moved terminal or wire. */
  private mark(at: Point, chosen: boolean): Point {
    const onMovedWire = this.sheet.design.wires.some(
      (wire) => this.selection.has(Keys.wire(wire)) && Geometry.liesOn(wire, at),
    );
    return chosen || onMovedWire || this.moved.has(Geometry.key(at)) ? this.transform.point(at) : at;
  }

  /** The keys of the selection after the move. */
  private keys(components: readonly Component[], grounds: readonly Point[], labels: Design["labels"]): string[] {
    const design = this.sheet.design;
    const kept = components.filter((component) => this.selection.has(Keys.component(component)));
    const wires = design.wires
      .filter((wire) => this.selection.has(Keys.wire(wire)))
      .map((wire) => {
        const [start, end] = Geometry.ends(wire);
        return Keys.wire(Geometry.segment(this.transform.point(start), this.transform.point(end)));
      });
    const movedGrounds = grounds.filter((_, place) => {
      const before = design.grounds[place];
      return before !== undefined && this.selection.has(Keys.ground(before));
    });
    const movedLabels = labels.filter((_, place) => {
      const before = design.labels[place];
      return before !== undefined && this.selection.has(Keys.label(before));
    });
    return [
      ...kept.map((component) => Keys.component(component)),
      ...wires,
      ...movedGrounds.map((ground) => Keys.ground(ground)),
      ...movedLabels.map((label) => Keys.label(label)),
      ...design.probes.filter((probe) => this.selection.has(Keys.probe(probe))).map((probe) => Keys.probe(probe)),
    ];
  }
}
