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

/** The drawing and its history as they were before the first piece of a wire. */
export interface Origin {
  readonly design: Design;
  readonly history: History;
}

/** A drawing with its history, as a change of the wire finds and leaves them. */
export type Step = Origin;

/** The record of one wire in hand. */
export class Laid {
  /** The unit pieces of wire, each as its two ends. */
  private readonly units: ReadonlySet<string>;
  /** The history as this wire last wrote it. */
  private readonly written: History | undefined;
  /** Where taking the wire back returns to; nothing once anything else was done among or after its pieces. */
  private readonly origin: Origin | undefined;

  /** A record of `units`, last written to `written`, that began at `origin`. */
  private constructor(units: ReadonlySet<string>, written: History | undefined, origin: Origin | undefined) {
    this.units = units;
    this.written = written;
    this.origin = origin;
  }

  /** The record of a wire that has laid nothing. */
  public static nothing(): Laid {
    return new Laid(new Set(), undefined, undefined);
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

  /**
   * The record after this wire changed the drawing from `was` to `is`. Pieces alone can be taken back; a part that
   * comes with a change is none of the wire, so that pieces laid before it stay.
   */
  public adding(was: Step, is: Step): Laid {
    const before = Laid.unitsOf(was.design.wires);
    const units = [...Laid.unitsOf(is.design.wires)].filter((unit) => !before.has(unit) || this.units.has(unit));
    return new Laid(new Set(units), is.history, this.originAfter(was, is));
  }

  /**
   * Where taking back returns to after a change from `was` to `is`: the drawing before the first piece, for as long as
   * every change since is a piece of this wire.
   */
  private originAfter(was: Step, is: Step): Origin | undefined {
    if (is.design.components.length > was.design.components.length) {
      return undefined;
    }
    if (this.units.size === 0) {
      return was;
    }
    return this.continues(was.history) ? this.origin : undefined;
  }

  /**
   * Where taking the wire back returns to, the history being `history`; nothing without a piece, or when anything else
   * was done since the first one.
   */
  public restorable(history: History): Origin | undefined {
    return this.units.size > 0 && this.continues(history) ? this.origin : undefined;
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
