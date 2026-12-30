import { useMemo, useRef, useState } from "react";

import { useStudio, useView } from "../../hooks/useStudio";
import { useValues } from "../../hooks/usePlot";
import { useZoomWheel } from "../../hooks/useZoomWheel";
import { PlotWheel } from "../../model/WheelTurn";
import type { Point } from "../../model/Geometry";
import { OverlayMarks } from "../../model/Overlay";
import type { PlotState } from "../../model/Plot";
import { Peaks } from "../../model/Peaks";
import { PlotGestures, type PlotGesture } from "../../model/PlotGestures";
import type { Extents } from "../../model/PlotLimits";
import type { Frame } from "../../model/PlotLayout";
import type { ResultSummary } from "../../model/ResultAnswers";
import { PlotTools } from "../../model/PlotTool";
import { Screen } from "../../model/Screen";
import { States } from "../../model/State";
import type { PanePicture } from "../../plot/Picture";
import type { EditedAxis } from "./AxisEditor";
import { EdgeMarks } from "./EdgeMarks";
import { PlotMarks } from "./PlotMarks";
import { useCard, useChange } from "../../hooks/useCard";

/** The pointer over a plot: its gestures, the cursors and markers, and the values under it. */
export function PlotSurface(props: {
  summary: ResultSummary;
  plot: PlotState;
  frames: readonly Frame[];
  panes: readonly PanePicture[];
  atA: ReadonlyMap<number, number>;
  atB: ReadonlyMap<number, number>;
  edit: (axis: EditedAxis | undefined) => void;
  data: Extents;
}) {
  const change = useChange();
  const card = useCard();
  const studio = useStudio();
  const { summary, plot, frames, panes, data } = props;
  const scale = summary.scale ?? { name: "x", unit: "" };
  const surface = useRef<SVGSVGElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const tool = useView((state) => States.active(state)?.results.tools[summary.analysis]) ?? PlotTools.START;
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
  const cut = useMemo(
    () => panes.flatMap((pane) => Peaks.marks(pane, summary.scale ?? { name: "x", unit: "" })),
    [panes, summary.scale],
  );
  const moveTo = (next: Point) => {
    setPointer(next);
    if (gesture?.kind === "pan") {
      change((current) => PlotGestures.panned(current, gesture, next, data));
    } else if (gesture?.kind === "stretch") {
      change((current) => PlotGestures.stretched(current, gesture, next, data));
    } else if (gesture?.kind === "box") {
      setGesture({ ...gesture, to: next });
    } else if (gesture?.kind === "cursor") {
      const pane = panes[gesture.pane];
      if (pane !== undefined) {
        const x = pane.x.value(Math.min(1, Math.max(0, (next[0] - pane.box.left) / pane.box.width)));
        change((current) => {
          const cursor = current[gesture.which];
          return cursor === undefined ? current : { ...current, [gesture.which]: { ...cursor, at: x } };
        });
      }
    }
  };
  const [turns] = useState(() => new PlotWheel());
  useZoomWheel(
    holder,
    (where, factor, vertical) => {
      change((current) => PlotGestures.wheeled(current, panes, where, { factor, vertical }, data));
    },
    (turn, notch) => turns.zoom(turn, notch),
  );
  return (
    <div className="plot-surface" ref={holder}>
      <svg
        ref={surface}
        className={PlotGestures.pointerShape(gesture, spot, tool)}
        role="application"
        aria-label="Plot"
        onPointerDown={(event) => {
          event.preventDefault();
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          event.currentTarget.setPointerCapture(event.pointerId);
          const { screen: at, ...buttons } = Screen.press(event);
          setGesture(PlotGestures.press(plot, panes, { at, ...buttons }, tool));
          props.edit(undefined);
        }}
        onPointerMove={(event) => {
          const next = Screen.point(event);
          studio.hover.at(next, card, [event.clientX, event.clientY]);
          moveTo(next);
        }}
        onPointerUp={(event) => {
          const to = Screen.point(event);
          if (gesture?.kind === "box") {
            const pane = panes[gesture.pane];
            if (pane !== undefined) {
              change((current) => PlotGestures.boxed(current, pane, gesture.from, to, data));
            }
            // One box per press of the tool: Shift and a drag takes another.
            if (tool === "zoom") {
              studio.results.hold(PlotTools.START);
            }
          } else if (gesture?.kind === "cursor") {
            void studio.hover.settle(card, gesture.which);
          } else if (gesture?.kind === "put") {
            void studio.hover.put(card, gesture.what, to);
            // It is placed: a next drag moves the plot again, and the line itself may still be dragged.
            studio.results.hold(PlotTools.START);
          }
          setGesture(undefined);
        }}
        onPointerLeave={(event) => {
          setPointer(undefined);
          studio.hover.moved([event.clientX, event.clientY]);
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
        <EdgeMarks marks={cut} />
        <PlotMarks marks={OverlayMarks.of(plot, frames, panes, props.atA, props.atB)} />
        {gesture?.kind === "box" ? <rect className="rubber" {...OverlayMarks.box(gesture.from, gesture.to)} /> : null}
      </svg>
      {view !== undefined && at !== undefined && frame !== undefined && pointer !== undefined ? (
        <pre className={OverlayMarks.tipSide(view, pointer)} style={{ left: pointer[0], top: pointer[1] }}>
          {OverlayMarks.tip(frame, values, at, scale)}
        </pre>
      ) : null}
    </div>
  );
}
