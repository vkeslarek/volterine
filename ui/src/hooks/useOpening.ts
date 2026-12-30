import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";

import { Opening, type Mark } from "../model/Opening";

/**
 * The panel that opens at a mark while `open`, placed where the window holds it whole. The mark is what holds the panel,
 * unless `at` says another.
 */
export function useOpening<Panel extends HTMLElement = HTMLDivElement>(
  open: boolean,
  at?: (holder: DOMRect) => Mark,
): { panel: RefObject<Panel | null>; style: CSSProperties } {
  const panel = useRef<Panel>(null);
  const [style, setStyle] = useState<CSSProperties>({ top: 0, left: 0 });
  const marked = useRef(at);
  useLayoutEffect(() => {
    marked.current = at;
  });
  useLayoutEffect(() => {
    const shown = panel.current;
    const holder = shown?.parentElement?.getBoundingClientRect();
    if (!open || shown === null || holder === undefined) {
      return;
    }
    const place = () => {
      const mark = marked.current?.(holder) ?? holder;
      const inside = { width: window.innerWidth, height: window.innerHeight };
      setStyle(Opening.corner(mark, shown.offsetWidth, shown.offsetHeight, inside));
    };
    place();
    const grown = new ResizeObserver(place);
    grown.observe(shown);
    return () => {
      grown.disconnect();
    };
  }, [open]);
  return { panel, style };
}
