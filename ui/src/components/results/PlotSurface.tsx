import { useRef, useState } from "react";

import { useStudio } from "../../hooks/useStudio";
import { useValues, useWheel } from "../../hooks/usePlot";
import type { Point } from "../../model/Geometry";
import { OverlayMarks } from "../../model/Overlay";
import type { PlotState } from "../../model/Plot";
import { PlotGestures, type PlotGesture } from "../../model/PlotGestures";
import type { Frame } from "../../model/PlotLayout";
import type { ResultSummary } from "../../model/ResultAnswers";
import { Screen } from "../../model/Screen";
import type { PanePicture } from "../../plot/Picture";
import type { EditedAxis } from "./AxisEditor";
import { PlotMarks } from "./PlotMarks";

/** The pointer over a plot: its gestures, the cursors and markers, and the values under it. */
export function PlotSurface(props: {
  summary: ResultSummary;
  plot: PlotState;
  frames: readonly Frame[];
  panes: readonly PanePicture[];
  atA: ReadonlyMap<number, number>;
  atB: ReadonlyMap<number, number>;
  edit: (axis: EditedAxis | undefined) => void;
}) {
  const studio = useStudio();
  const { summary, plot, frames, panes } = props;
  const surface = useRef<SVGSVGElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const [gesture, setGesture] = useState<PlotGesture | undefined>(undefined);
  const [pointer, setPointer] = useState<Point | undefined>(undefined);
  const spot = pointer === undefined ? undefined : PlotGestures.spot(panes, pointer);
  const view = spot?.zone === "frame" && gesture === undefined ? panes[spot.pane] : undefined;
  const frame = spot === undefined ? undefined : frames[spot.pane];
  const at =
    view === undefined || pointer === undefined
      ? undefined
      : view.x.value((pointer[0] - view.box.left) / view.box.width);
  const values = useValues(summary, frames, at);
  const moveTo = (next: Point) => {
    setPointer(next);
    studio.hover.at(next);
    if (gesture?.kind === "pan") {
      studio.results.change((current) => PlotGestures.panned(current, gesture, next));
    } else if (gesture?.kind === "box") {
      setGesture({ ...gesture, to: next });
    } else if (gesture?.kind === "cursor") {
      const pane = panes[gesture.pane];
      if (pane !== undefined) {
        const x = pane.x.value(Math.min(1, Math.max(0, (next[0] - pane.box.left) / pane.box.width)));
        studio.results.change((current) => {
          const cursor = current[gesture.which];
          return cursor === undefined ? current : { ...current, [gesture.which]: { ...cursor, at: x } };
        });
      }
    }
  };
  useWheel(holder, (where, factor, vertical) => {
    studio.results.change((current) => PlotGestures.wheeled(current, panes, where, factor, vertical));
  });
  return (
    <div className="plot-surface" ref={holder}>
      <svg
        ref={surface}
        className={gesture?.kind === "pan" ? "cursor-pan" : ""}
        role="application"
        aria-label="Plot"
        onPointerDown={(event) => {
          event.preventDefault();
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          event.currentTarget.setPointerCapture(event.pointerId);
          const press = { at: Screen.point(event), button: event.button, control: event.ctrlKey || event.metaKey };
          setGesture(PlotGestures.press(plot, panes, press));
          props.edit(undefined);
        }}
        onPointerMove={(event) => {
          moveTo(Screen.point(event));
        }}
        onPointerUp={(event) => {
          const to = Screen.point(event);
          if (gesture?.kind === "box") {
            const pane = panes[gesture.pane];
            if (pane !== undefined) {
              studio.results.change((current) => PlotGestures.boxed(current, pane, gesture.from, to));
            }
          }
          setGesture(undefined);
        }}
        onPointerLeave={() => {
          setPointer(undefined);
          studio.hover.at(undefined);
        }}
        onDoubleClick={(event) => {
          const found = PlotGestures.spot(panes, Screen.point(event));
          if (found !== undefined && found.zone !== "frame") {
            props.edit({ pane: found.pane, side: found.zone });
          }
        }}
        onAuxClick={(event) => {
          event.preventDefault();
        }}
      >
        <PlotMarks marks={OverlayMarks.of(plot, frames, panes, props.atA, props.atB)} />
        {gesture?.kind === "box" ? <rect className="rubber" {...OverlayMarks.box(gesture.from, gesture.to)} /> : null}
      </svg>
      {view !== undefined && at !== undefined && frame !== undefined && pointer !== undefined ? (
        <pre className={OverlayMarks.tipSide(view, pointer)} style={{ left: pointer[0], top: pointer[1] }}>
          {OverlayMarks.tip(frame, values, at, summary.scale ?? { name: "x", unit: "" })}
        </pre>
      ) : null}
    </div>
  );
}
