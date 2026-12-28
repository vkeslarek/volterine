import { useRef } from "react";

import { useStudio, useView } from "../../hooks/useStudio";

/** The top edge of the results, which a drag moves. */
export function Divider() {
  const studio = useStudio();
  const height = useView((state) => state.results.height);
  const grab = useRef<{ y: number; height: number } | undefined>(undefined);
  return (
    <div
      className="divider-line"
      role="separator"
      aria-label="Resize the results"
      aria-orientation="horizontal"
      aria-valuenow={height}
      tabIndex={0}
      onKeyDown={(event) => {
        const step = event.key === "ArrowUp" ? 24 : event.key === "ArrowDown" ? -24 : 0;
        if (step !== 0) {
          event.preventDefault();
          event.stopPropagation();
          studio.results.resize(height + step, window.innerHeight - 76);
        }
      }}
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        grab.current = { y: event.clientY, height };
      }}
      onPointerMove={(event) => {
        if (grab.current !== undefined) {
          const wanted = grab.current.height + grab.current.y - event.clientY;
          studio.results.resize(wanted, window.innerHeight - 76);
        }
      }}
      onPointerUp={() => {
        grab.current = undefined;
      }}
    />
  );
}
