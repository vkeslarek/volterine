import { useState } from "react";

import type { Extents } from "../../model/PlotLimits";
import { RangeBar, type Grip, type Small } from "../../model/RangeBar";
import { Screen } from "../../model/Screen";
import type { AxisScale } from "../../plot/AxisScale";
import { useChange } from "../../hooks/useCard";

/** A drag of the window: what was taken, where, and what showed then. */
interface Held {
  readonly grip: Grip;
  readonly from: number;
  readonly start: AxisScale;
}

/** The whole run in small, and a window on it that moves and stretches what the plot shows. */
export function RunBar(props: {
  left: number;
  width: number;
  x: AxisScale;
  whole: AxisScale;
  curves: readonly Small[];
  data: Extents;
}) {
  const change = useChange();
  const { x, whole, width, data } = props;
  const [held, setHeld] = useState<Held | undefined>(undefined);
  const [left, right] = RangeBar.window(x, whole);
  const beyond = RangeBar.beyond(x, data.x);
  const drag = (taken: Held, at: number) => {
    const next = RangeBar.dragged(taken.grip, taken.start, whole, (at - taken.from) / width);
    change((plot) => RangeBar.applied(plot, taken.start, next, taken.grip, data));
  };
  return (
    <svg
      className={held === undefined ? "run-bar" : "run-bar held"}
      style={{ marginLeft: props.left }}
      width={width}
      height={RangeBar.HEIGHT}
      role="group"
      aria-label="The whole run"
      tabIndex={0}
      onKeyDown={(event) => {
        if (RangeBar.takes(event.key)) {
          event.preventDefault();
          event.stopPropagation();
          change((plot) => RangeBar.keyed(plot, x, event.key, data));
        }
      }}
      onPointerDown={(event) => {
        event.preventDefault();
        // Only the left button takes the window.
        if (event.button !== 0) {
          return;
        }
        event.currentTarget.setPointerCapture(event.pointerId);
        const [at] = Screen.point(event);
        const grip =
          event.target instanceof Element ? RangeBar.grip(event.target.getAttribute("data-grip")) : undefined;
        const start = grip === undefined ? RangeBar.centred(x, whole, at / width) : x;
        if (grip === undefined) {
          change((plot) => RangeBar.applied(plot, x, start, "window", data));
        }
        setHeld({ grip: grip ?? "window", from: at, start });
      }}
      onPointerMove={(event) => {
        if (held !== undefined) {
          drag(held, Screen.point(event)[0]);
        }
      }}
      onPointerUp={() => {
        setHeld(undefined);
      }}
      onDoubleClick={() => {
        change((plot) => ({ ...plot, x: undefined }));
      }}
    >
      <title>Drag the window to move, an end of it to magnify; double-click for the whole run</title>
      <rect className="run-bar-ground" width={width} height={RangeBar.HEIGHT} />
      {props.curves.map((curve) => (
        <path key={curve.key} className={`run-bar-curve trace-${String(curve.colour % 6)}`} d={curve.path} />
      ))}
      <rect
        className="run-bar-window"
        data-grip="window"
        {...RangeBar.span(left, right, width)}
        height={RangeBar.HEIGHT}
      />
      {beyond.left ? <path className="run-bar-beyond" data-side="left" d={RangeBar.chevron("left", width)} /> : null}
      {beyond.right ? <path className="run-bar-beyond" data-side="right" d={RangeBar.chevron("right", width)} /> : null}
      {(["from", "to"] as const).map((grip) => (
        <g key={grip} transform={RangeBar.handle(grip === "from" ? left : right, width)}>
          <rect className="run-bar-take" data-grip={grip} x={-6} width={12} height={RangeBar.HEIGHT} />
          <rect
            className="run-bar-handle"
            data-handle={grip}
            x={-2}
            y={3}
            width={4}
            height={RangeBar.HEIGHT - 6}
            rx={2}
          />
        </g>
      ))}
    </svg>
  );
}
