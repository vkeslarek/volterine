/** Keeping what a key marks where it can be seen. */

import { useEffect, useRef, type RefObject } from "react";

/** A ref for an element that the lists around it scroll into sight while `marked`. */
export function useInSight(marked: boolean): RefObject<HTMLDivElement | null> {
  const seen = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (marked) {
      seen.current?.scrollIntoView({ block: "nearest" });
    }
  }, [marked]);
  return seen;
}
