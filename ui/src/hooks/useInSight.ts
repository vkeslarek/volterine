/** Keeping what a key marks where it can be seen. */

import { useEffect, useRef, type RefObject } from "react";

/** A ref for an element that the lists around it scroll into sight while `marked`. */
export function useInSight<Shown extends HTMLElement = HTMLDivElement>(marked: boolean): RefObject<Shown | null> {
  const seen = useRef<Shown>(null);
  useEffect(() => {
    if (marked) {
      seen.current?.scrollIntoView({ block: "nearest" });
    }
  }, [marked]);
  return seen;
}
