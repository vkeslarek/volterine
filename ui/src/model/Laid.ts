/**
 * What the wire in hand has laid: its pieces, as the steps of the grid they cover, and the step of the history it wrote
 * last. Pieces are told by the ground they cover, so that other edits may cut or unite the wires that hold them.
 */

import type { Design } from "./Design";
import { Geometry, type Point, type Segment } from "./Geometry";
import type { History } from "./History";
import { Pruning } from "./Pruning";
import type { Sheet } from "./Sheet";
import type { Tool } from "./Tool";

/** What is said of a wire left open in the drawing of a project that is not named. */
const STAYS = "The wire stays in the drawing";

/** The record of one wire in hand. */
export class Laid {
  /** The unit pieces of wire, each as its two ends. */
  private readonly units: ReadonlySet<string>;
  /** The history as this wire last wrote it. */
  private readonly written: History | undefined;

  /** A record of `units`, last written to `written`. */
  private constructor(units: ReadonlySet<string>, written: History | undefined) {
    this.units = units;
    this.written = written;
  }

  /** The record of a wire that has laid nothing. */
  public static nothing(): Laid {
    return new Laid(new Set(), undefined);
  }

  /** The record the hand holds, with a wire drawn from somewhere or a part tied to one; nothing otherwise. */
  public static inHand(tool: Tool): Laid | undefined {
    if (tool.kind === "wire" && tool.from !== undefined) {
      return tool.laid ?? Laid.nothing();
    }
    return tool.kind === "place" ? tool.tie?.laid : undefined;
  }

  /** What is said of pieces left open, in the drawing in view or in that of the project `title`. */
  public static stays(title?: string): string {
    return title === undefined ? `${STAYS}, open at its end.` : `${STAYS} of ${title}, open at its end.`;
  }

  /** Whether `notice` speaks of the drawing of a project by name, and so holds with another in view. */
  public static namesDrawing(notice: string | undefined): boolean {
    return notice?.startsWith(`${STAYS} of `) === true;
  }

  /** Whether the last step of `history` is one this wire wrote, so that what it lays next is part of it. */
  public continues(history: History): boolean {
    return history === this.written;
  }

  /** The record after this wire changed `before` into `after`, leaving the history `history`. */
  public adding(before: Design, after: Design, history: History): Laid {
    const was = Laid.unitsOf(before.wires);
    const is = Laid.unitsOf(after.wires);
    const added = [...is].filter((unit) => !was.has(unit) || this.units.has(unit));
    return new Laid(new Set(added), history);
  }

  /** Whether every piece is still in the drawing. */
  public whole(design: Design): boolean {
    return this.present(design).length === this.units.size;
  }

  /** Whether some piece is still in the drawing. */
  public any(design: Design): boolean {
    return this.present(design).length > 0;
  }

  /** Whether a piece that is in the drawing of `sheet` has an end where nothing is. */
  public open(sheet: Sheet): boolean {
    const ends = new Set(this.present(sheet.design).flatMap((unit) => Laid.ends(unit)));
    return Laid.looseEnds(sheet).some((at) => ends.has(at));
  }

  /**
   * Whether a change from `before` to `after`, which took some piece, leaves wire open: a piece that is still there, or
   * an end of wire that was none before.
   */
  public leftOpen(before: Sheet, after: Sheet): boolean {
    const was = new Set(Laid.looseEnds(before));
    return this.open(after) || Laid.looseEnds(after).some((at) => !was.has(at));
  }

  /** The drawing of `sheet` without the pieces, and without nothing else. */
  public without(sheet: Sheet): Design {
    const wires = sheet.design.wires.flatMap((wire) => this.rest(wire));
    return sheet.normal({ ...sheet.design, wires });
  }

  /** The stretches of `wire` that are none of this wire's pieces. */
  private rest(wire: Segment): Segment[] {
    const kept: [Point, Point][] = [];
    for (const unit of Laid.unitsOf([wire])) {
      if (this.units.has(unit)) {
        continue;
      }
      const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = unit.split(",").map(Number);
      const last = kept.at(-1);
      if (last !== undefined && Geometry.same(last[1], [x1, y1])) {
        last[1] = [x2, y2];
      } else {
        kept.push([
          [x1, y1],
          [x2, y2],
        ]);
      }
    }
    return kept.map(([from, to]) => Geometry.segment(from, to));
  }

  /** The pieces that the wires of `design` cover. */
  private present(design: Design): string[] {
    const covered = Laid.unitsOf(design.wires);
    return [...this.units].filter((unit) => covered.has(unit));
  }

  /** The steps of the grid that `wires` cover, along each from its lower end. */
  private static unitsOf(wires: readonly Segment[]): Set<string> {
    const units = new Set<string>();
    for (const [x1, y1, x2, y2] of wires) {
      const [left, top] = [Math.min(x1, x2), Math.min(y1, y2)];
      const across = y1 === y2;
      const length = Math.abs(across ? x2 - x1 : y2 - y1);
      for (let step = 0; step < length; step += 1) {
        const from: Point = across ? [left + step, top] : [left, top + step];
        const to: Point = across ? [from[0] + 1, top] : [left, from[1] + 1];
        units.add(Geometry.segment(from, to).join(","));
      }
    }
    return units;
  }

  /** The keys of the two ends of a unit. */
  private static ends(unit: string): string[] {
    const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = unit.split(",").map(Number);
    return [Geometry.key([x1, y1]), Geometry.key([x2, y2])];
  }

  /** The keys of the points where one wire stops with no terminal, ground or label there. */
  private static looseEnds(sheet: Sheet): string[] {
    const { grounds, labels, wires } = sheet.design;
    const held = new Set(
      [...sheet.terminals().map((terminal) => terminal.at), ...grounds, ...labels.map((label) => label.at)].map((at) =>
        Geometry.key(at),
      ),
    );
    return Pruning.looseEnds(wires, (at) => held.has(Geometry.key(at))).map((at) => Geometry.key(at));
  }
}
