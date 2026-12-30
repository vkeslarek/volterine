/** The wheel and the size of the sheet's element, which React's handlers cannot give. */

import { useEffect, useRef, type RefObject } from "react";

import { useStudio } from "./useStudio";
import { useZoomWheel } from "./useZoomWheel";

/** A ref for the sheet's element: its wheel zooms at the pointer and its size is kept. */
export function useSheetSurface(): RefObject<HTMLDivElement | null> {
  const studio = useStudio();
  const surface = useRef<HTMLDivElement>(null);
  useZoomWheel(surface, (point, factor) => {
    studio.pointing.zoom(point, factor);
  });
  useEffect(() => {
    const element = surface.current;
    if (element === null) {
      return undefined;
    }
    let before = 0;
    const sizes = new ResizeObserver(() => {
      const height = element.clientHeight;
      studio.store.set({ area: [element.clientWidth, height] });
      // Results opening under the sheet must not hide what is drawn; a sheet of no height is the whole window of them.
      if (height > 0 && height < before) {
        studio.editing.uncover(height);
      }
      before = height;
    });
    sizes.observe(element);
    return () => {
      sizes.disconnect();
    };
  }, [studio]);
  return surface;
}
