import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";

import { Opening } from "../model/Opening";

/** The panel that opens at a mark while `open`, placed where the window holds it whole. */
export function useOpening(open: boolean): { panel: RefObject<HTMLDivElement | null>; style: CSSProperties } {
  const panel = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({});
  useLayoutEffect(() => {
    const shown = panel.current;
    const mark = shown?.parentElement?.getBoundingClientRect();
    if (!open || shown === null || mark === undefined) {
      return;
    }
    const top = Opening.top(mark, shown.offsetHeight, window.innerHeight);
    const left = Math.max(0, mark.right - shown.offsetWidth);
    setStyle({ top, left });
  }, [open]);
  return { panel, style };
}
