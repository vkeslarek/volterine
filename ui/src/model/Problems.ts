/**
 * The faults of a drawing as the footer counts them and the sheet marks them: by place, so that what is counted is what
 * can be seen.
 */

import type { Issue } from "./Answers";
import { Geometry, type Point } from "./Geometry";
import type { Sheet } from "./Sheet";
import { States, type Drawn } from "./State";

/** Reading the faults of a drawing. */
export class Problems {
  /**
   * The places at fault: the faults at one point are one, those of one part or name that stand nowhere are one, and
   * each fault of the whole sheet is one.
   */
  public static places(issues: readonly Issue[]): number {
    const places = issues.map((issue) =>
      issue.at === undefined ? (issue.element ?? issue.message) : Geometry.key(issue.at),
    );
    return new Set(places).size;
  }

  /** The points of the faults that no terminal of `sheet` marks: a ground, a label or a probe on nothing. */
  public static bare(sheet: Sheet, issues: readonly Issue[]): Point[] {
    const pins = new Set(sheet.terminals().map((terminal) => Geometry.key(terminal.at)));
    const points = issues.flatMap((issue) => (issue.at === undefined ? [] : [issue.at]));
    return [...new Map(points.map((at) => [Geometry.key(at), at])).values()].filter(
      (at) => !pins.has(Geometry.key(at)),
    );
  }

  /** Whether the drawing was put to a run or a check, before which a fault is only something not done yet. */
  public static judged(tab: Drawn): boolean {
    return tab.judged || tab.results.list.length > 0 || tab.found !== undefined || States.unread(tab).length > 0;
  }
}
