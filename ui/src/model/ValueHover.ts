/** The values of what is under the pointer that the sheet does not write. */

import { Connectivity } from "./Connectivity";
import type { Point } from "./Geometry";
import { Reach } from "./Reach";
import type { Sheet } from "./Sheet";
import { LEAST_ZOOM, type SheetValue, type Written } from "./SheetValues";
import type { Viewport } from "./Viewport";

/** What the pointer is on. */
export class ValueHover {
  /**
   * The values to tell at `world`: of a terminal or a wire the voltage of its net, of a part its current, each only when
   * the sheet does not show it.
   */
  public static at(sheet: Sheet, written: Written, viewport: Viewport, world: Point): SheetValue[] {
    const keys = ValueHover.keys(sheet, viewport, world);
    const small = viewport.zoom < LEAST_ZOOM;
    return written.values.filter((value) => keys.includes(value.key) && (small || value.at === undefined));
  }

  /** The keys of the values of what is at `world`. */
  private static keys(sheet: Sheet, viewport: Viewport, world: Point): string[] {
    const nets = Connectivity.of(sheet);
    const terminal = sheet.terminalNear(world, Reach.connector(viewport));
    if (terminal !== undefined) {
      return [`voltage ${nets.netOfTerminal(terminal.id) ?? ""}`];
    }
    const hit = sheet.elementAt(world, Reach.wire(viewport)) ?? "";
    const [kind = "", rest = ""] = hit.split(":");
    if (kind === "wire") {
      const [x = 0, y = 0] = rest.split(",").map(Number);
      return [`voltage ${nets.netAt([x, y])}`];
    }
    const component = sheet.design.components.find((each) => kind === "component" && each.name === rest);
    return component === undefined ? [] : [`current ${component.id}`];
  }
}
