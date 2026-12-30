/** The view the sheet is painted for. */

import { useEffect, useState } from "react";

import type { Point } from "../model/Geometry";
import { SheetLayer } from "../model/SheetLayer";
import type { Viewport } from "../model/Viewport";

/** How long the view rests before the sheet is painted for it. */
const REST = 120;

/**
 * The view to paint the sheet for, which lags behind `live` while the painted picture serves, and the transform that
 * shows it in `live`, none when it is painted for it. With `sharp` it never lags.
 */
export function usePainted(
  live: Viewport | undefined,
  area: Point,
  sharp: boolean,
): { painted: Viewport | undefined; transform: string | undefined } {
  const [painted, setPainted] = useState(live);
  useEffect(() => {
    const wait = setTimeout(() => {
      setPainted(live);
    }, REST);
    return () => {
      clearTimeout(wait);
    };
  }, [live]);
  if (live === undefined || painted === undefined || sharp || !SheetLayer.serves(painted, live, area)) {
    if (painted !== live) {
      setPainted(live);
    }
    return { painted: live, transform: undefined };
  }
  return { painted, transform: painted === live ? undefined : SheetLayer.transform(painted, live) };
}
