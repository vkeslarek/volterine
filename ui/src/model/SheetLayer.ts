/**
 * The sheet as a painted layer: while the view turns or is dragged, what is already painted moves as one picture, and
 * is painted anew when the hand rests or the picture no longer serves.
 */

import type { Point } from "./Geometry";
import type { Viewport } from "./Viewport";

/**
 * The one choice between moving a painted layer and painting the sheet anew at each step of the view. Off in 0.1.0
 * (user, 2026-12-30): the sheet is painted anew.
 */
export const SHEET_LAYERED = false;

/** What is painted beyond each edge of the sheet, as a share of its size. The style sheet and the grid say the same. */
export const MARGIN = 0.25;

/** A picture painted for one view, shown in another. */
export class SheetLayer {
  /**
   * Whether the picture of `painted` still serves for `live` on a sheet of `area` pixels: its scale is less than twice
   * and more than half of the live one, and with its margin it covers the whole sheet.
   */
  public static serves(painted: Viewport, live: Viewport, area: Point): boolean {
    const { times, x, y } = SheetLayer.move(painted, live);
    const covers = (shift: number, length: number): boolean =>
      shift - times * MARGIN * length <= 0 && shift + times * (1 + MARGIN) * length >= length;
    return times < 2 && times > 0.5 && covers(x, area[0]) && covers(y, area[1]);
  }

  /** The transform that shows the picture of `painted` where `live` has it. */
  public static transform(painted: Viewport, live: Viewport): string {
    const { times, x, y } = SheetLayer.move(painted, live);
    return `translate(${String(x)}px, ${String(y)}px) scale(${String(times)})`;
  }

  /** By how much the picture is scaled, and then shifted. */
  private static move(painted: Viewport, live: Viewport): { times: number; x: number; y: number } {
    const times = live.zoom / painted.zoom;
    return { times, x: live.x - times * painted.x, y: live.y - times * painted.y };
  }
}
