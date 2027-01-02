import { useMemo, type PointerEvent } from "react";

import { usePainted } from "../hooks/usePainted";
import { useSettled } from "../hooks/useSettled";
import { useStudio, useView } from "../hooks/useStudio";
import { useTab } from "../hooks/useTab";
import { useSheetSurface } from "../hooks/useSheetSurface";
import { Gestures } from "../model/Gesture";
import { Screen } from "../model/Screen";
import { SheetPreview } from "../model/SheetPreview";
import { LEAST_ZOOM } from "../model/SheetValues";
import { Results } from "../model/Results";
import { MARGIN, SheetLayer } from "../model/SheetLayer";
import { States } from "../model/State";
import { STEP } from "../model/Viewport";
import { ContextMenu } from "./ContextMenu";
import { Grid } from "./Grid";
import { LevelMarks } from "./LevelMarks";
import { Marks } from "./Marks";
import { OfferBar } from "./OfferBar";
import { OpenPinMarks } from "./OpenPinMarks";
import { Overlay } from "./Overlay";
import { PlacedParts } from "./PlacedParts";
import { ValueMarks } from "./ValueMarks";
import { ValuesNote } from "./ValuesNote";
import { ValueTip } from "./ValueTip";
import { VoltLegend } from "./VoltLegend";
import { VoltMarks } from "./VoltMarks";
import { Welcome } from "./Welcome";
import { Wiring } from "./Wiring";

/** How long the view stands still before lines take the width of the new zoom, without a layer. */
const STILL = 120;

/** The drawing of the project in view. */
export function SheetView() {
  const studio = useStudio();
  const catalog = useView((state) => state.catalog);
  const tab = useTab();
  const viewport = useView((state) => States.active(state)?.viewport);
  const tool = useView((state) => state.tool.kind);
  const gesture = useView((state) => state.gesture);
  // Panning and boxing change nothing of the drawing: only a drag of parts or wires is previewed.
  const drag = useView((state) => Gestures.drag(state.gesture));
  const onConnector = useView((state) => state.onConnector);
  const surface = useSheetSurface();
  const live = useView((state) => Results.operatingOf(States.active(state)?.results).moment !== undefined);
  const area = useView((state) => state.area);
  const layered = useView((state) => state.layered);
  // A gesture that edits, or something in the hand, works on a sharp drawing: only looking moves a painted layer.
  const editing = (gesture !== undefined && gesture.kind !== "pan") || tool !== "select";
  const sharp = !layered || editing;
  const { painted, transform } = usePainted(viewport, area, sharp);
  // Every line's width follows the scale, so a change of it restyles the whole drawing: where no layer is moved, only
  // the drawing's transform changes while the zoom turns.
  const settled = useSettled(viewport?.scale() ?? STEP, STILL);
  const design = tab?.design;
  const chosen = tab?.selection;
  const view = useMemo(
    () =>
      catalog === undefined || design === undefined || chosen === undefined
        ? undefined
        : SheetPreview.of(design, chosen, catalog, drag),
    [catalog, design, chosen, drag],
  );
  if (view === undefined || viewport === undefined || painted === undefined || catalog === undefined) {
    return (
      <div className="sheet" ref={surface}>
        <Welcome />
      </div>
    );
  }
  const { sheet, selection } = view;
  const cursor = Screen.cursor(tool, gesture, onConnector);
  // The drawing may be shown moved: places of the pointer are taken from the sheet, which never is.
  const placed = (event: PointerEvent<SVGSVGElement>) => ({
    clientX: event.clientX,
    clientY: event.clientY,
    currentTarget: event.currentTarget.parentElement ?? event.currentTarget,
  });
  return (
    <div className="sheet" ref={surface}>
      <svg
        className={`canvas cursor-${cursor} ${tool === "probe" ? "probing" : ""} ${layered ? "layered" : ""}`}
        style={{ transform }}
        aria-label="Schematic"
        onPointerDown={(event) => {
          event.preventDefault();
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          event.currentTarget.setPointerCapture(event.pointerId);
          const { button, ctrlKey, metaKey, shiftKey } = event;
          studio.pointing.down(Screen.press({ ...placed(event), button, ctrlKey, metaKey, shiftKey }));
        }}
        onPointerMove={(event) => {
          studio.pointing.move(Screen.point(placed(event)));
        }}
        onPointerUp={(event) => {
          studio.pointing.up(Screen.point(placed(event)));
        }}
        onPointerLeave={() => {
          studio.pointing.leave();
        }}
        onContextMenu={(event) => {
          event.preventDefault();
        }}
        onAuxClick={(event) => {
          event.preventDefault();
        }}
      >
        <Grid viewport={painted} margin={layered ? MARGIN : 0} />
        <g
          transform={`translate(${String(painted.x)} ${String(painted.y)}) scale(${String(painted.scale())})`}
          style={{ "--scale": sharp ? settled : painted.scale() }}
        >
          <Wiring sheet={sheet} selection={selection} />
          <PlacedParts sheet={sheet} selection={selection} layer="lines" />
          <OpenPinMarks sheet={sheet} />
          <PlacedParts sheet={sheet} selection={selection} layer="letters" />
          <Marks sheet={sheet} selection={selection} />
          {live ? null : <ValueMarks sheet={sheet} shown={painted.zoom >= LEAST_ZOOM} />}
          <Overlay sheet={sheet} />
        </g>
      </svg>
      {live ? (
        // A layer of its own: a run that goes changes it many times a second, and the drawing under it is not painted.
        <svg className={`moment-layer ${layered ? "layered" : ""}`} style={{ transform }} aria-hidden="true">
          <g
            transform={`translate(${String(painted.x)} ${String(painted.y)}) scale(${String(painted.scale())})`}
            style={{ "--scale": sharp ? settled : painted.scale() }}
          >
            <VoltMarks sheet={sheet} selection={selection} />
            <LevelMarks sheet={sheet} selection={selection} />
            <ValueMarks sheet={sheet} shown={painted.zoom >= LEAST_ZOOM} frame={SheetLayer.frame(painted, area)} />
          </g>
        </svg>
      ) : null}
      <ValuesNote sheet={sheet} />
      {live ? <VoltLegend sheet={sheet} selection={selection} /> : null}
      <ValueTip sheet={sheet} viewport={viewport} />
      <OfferBar sheet={sheet} viewport={viewport} />
      <ContextMenu />
    </div>
  );
}
