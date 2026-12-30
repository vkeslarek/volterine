/** Keeping what a key marks where it can be seen. */

import { useEffect, useRef, type RefObject } from "react";

/** A ref for an element that the lists around it scroll into sight while `marked`. */
export function useInSight<Shown extends HTMLElement = HTMLDivElement>(marked: boolean): RefObject<Shown | null> {
  const seen = useRef<Shown>(null);
  useEffect(() => {
    const shown = marked ? seen.current : null;
    if (shown === null) {
      return undefined;
    }
    const show = () => {
      shown.scrollIntoView({ block: "nearest" });
    };
    show();
    // A row of tabs that changes width keeps its front tab in sight.
    const row = shown.closest("[role=tablist]");
    if (row === null) {
      return undefined;
    }
    const watch = new ResizeObserver(show);
    watch.observe(row);
    return () => {
      watch.disconnect();
    };
  }, [marked]);
  return seen;
}
