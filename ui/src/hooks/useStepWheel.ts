/** The wheel over a value with steps. */

import { useRef, type WheelEvent } from "react";

import { StepWheel, Wheel } from "../model/WheelTurn";

/** A handler of the wheel that hands to `step` the steps its turns take. */
export function useStepWheel(step: (direction: 1 | -1) => void): (event: WheelEvent) => void {
  const held = useRef<StepWheel>(undefined);
  return (event) => {
    held.current ??= new StepWheel();
    const turn = { delta: event.deltaY, mode: event.deltaMode, pinch: event.ctrlKey, time: event.timeStamp };
    const taken = held.current.step(turn, Wheel.notch(navigator.userAgent, window.innerHeight));
    if (taken !== 0) {
      step(taken);
    }
  };
}
