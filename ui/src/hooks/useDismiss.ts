import { useEffect, useRef, type RefObject } from "react";

/**
 * Closes what is open on Escape, which gives the keys back to the button that opened it, and on a press outside `held`, which holds it and the button that opened it, so that a
 * second press of that button is its own.
 */
export function useDismiss<Held extends Element>(
  open: boolean,
  close: () => void,
  /** The ref that already holds it; without one the answer is the ref to give it. */
  given?: RefObject<Held | null>,
): RefObject<Held | null> {
  const own = useRef<Held>(null);
  const held = given ?? own;
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) {
      return;
    }
    // The press that opened it may still be on its way here.
    const since = performance.now();
    const pressed = (event: PointerEvent) => {
      if (event.timeStamp > since && event.target instanceof Node && held.current?.contains(event.target) === false) {
        latest.current();
      }
    };
    const typed = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        // What had the keys goes with what closes: the button that opened it has them again.
        if (held.current?.contains(document.activeElement) === true) {
          held.current.querySelector<HTMLElement>("[aria-expanded=true], [aria-pressed=true]")?.focus();
        }
        latest.current();
      }
    };
    // The press is heard after the page's own handling of it, so that the sheet knows what was open when it was pressed.
    document.addEventListener("pointerdown", pressed);
    document.addEventListener("keydown", typed, true);
    return () => {
      document.removeEventListener("pointerdown", pressed);
      document.removeEventListener("keydown", typed, true);
    };
  }, [open, held]);
  return held;
}
