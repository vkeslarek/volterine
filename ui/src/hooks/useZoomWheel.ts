/** The wheel over an element as a zoom, which React's handlers may not keep from scrolling. */

import { useEffect, useRef, type RefObject } from "react";

import type { Point } from "../model/Geometry";
import { Screen } from "../model/Screen";
import { Wheel, type TimedTurn } from "../model/WheelTurn";

/**
 * Hands to `turn` the place and the factor of the turns of the wheel over `element`: once a frame for all the events of
 * it, which a wheel may send many of. `sideways` says whether Shift was held. `zooms` is what a turn magnifies by:
 * without it, as on the sheet.
 */
export function useZoomWheel(
  element: RefObject<HTMLElement | null>,
  turn: (at: Point, factor: number, sideways: boolean) => void,
  zooms: (turn: TimedTurn, notch: number) => number = (each, notch) => Wheel.zoom(each, notch),
): void {
  const latest = useRef({ turn, zooms });
  useEffect(() => {
    latest.current = { turn, zooms };
  }, [turn, zooms]);
  useEffect(() => {
    const watched = element.current;
    if (watched === null) {
      return undefined;
    }
    let gathered: { at: Point; zoom: number; sideways: boolean } | undefined;
    let frame = 0;
    const apply = (): void => {
      if (gathered !== undefined) {
        const { at, zoom, sideways } = gathered;
        gathered = undefined;
        latest.current.turn(at, Math.exp(zoom), sideways);
      }
    };
    const wheel = (event: WheelEvent): void => {
      event.preventDefault();
      // Shift turns a wheel sideways in some systems: either way is read.
      const delta = event.deltaY === 0 ? event.deltaX : event.deltaY;
      const notch = Wheel.notch(navigator.userAgent, window.innerHeight);
      const read = { delta, mode: event.deltaMode, pinch: event.ctrlKey, time: event.timeStamp };
      const zoom = latest.current.zooms(read, notch);
      if (gathered === undefined) {
        frame = requestAnimationFrame(apply);
      }
      const at = Screen.point({ clientX: event.clientX, clientY: event.clientY, currentTarget: watched });
      gathered = { at, zoom: (gathered?.zoom ?? 0) + zoom, sideways: event.shiftKey };
    };
    watched.addEventListener("wheel", wheel, { passive: false });
    return () => {
      cancelAnimationFrame(frame);
      watched.removeEventListener("wheel", wheel);
    };
  }, [element]);
}
