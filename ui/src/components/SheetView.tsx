import { useMemo } from "react";

import { useSettled } from "../hooks/useSettled";
import { useStudio, useView } from "../hooks/useStudio";
import { useTab } from "../hooks/useTab";
import { useSheetSurface } from "../hooks/useSheetSurface";
import { Gestures } from "../model/Gesture";
import { Screen } from "../model/Screen";
import { SheetPreview } from "../model/SheetPreview";
import { LEAST_ZOOM } from "../model/SheetValues";
import { States } from "../model/State";
import { STEP } from "../model/Viewport";
import { ContextMenu } from "./ContextMenu";
import { Grid } from "./Grid";
import { HintLine } from "./HintLine";
import { Marks } from "./Marks";
import { OfferBar } from "./OfferBar";
import { OpenPinMarks } from "./OpenPinMarks";
import { Overlay } from "./Overlay";
import { PlacedParts } from "./PlacedParts";
import { ValueMarks } from "./ValueMarks";
import { ValuesNote } from "./ValuesNote";
import { ValueTip } from "./ValueTip";
import { Welcome } from "./Welcome";
import { Wiring } from "./Wiring";

/** How long the view stands still before lines take the width of the new zoom. */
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
  // Every line's width follows the scale, so a change of it restyles the whole drawing: while the zoom turns, only the
  // drawing's transform changes.
  const widthScale = useSettled(viewport?.scale() ?? STEP, STILL);
  const design = tab?.design;
  const chosen = tab?.selection;
  const view = useMemo(
    () =>
      catalog === undefined || design === undefined || chosen === undefined
        ? undefined
        : SheetPreview.of(design, chosen, catalog, drag),
    [catalog, design, chosen, drag],
  );
  if (view === undefined || viewport === undefined || catalog === undefined) {
    return (
      <div className="sheet" ref={surface}>
        <Welcome />
      </div>
    );
  }
  const { sheet, selection } = view;
  const cursor = Screen.cursor(tool, gesture, onConnector);
  return (
    <div className="sheet" ref={surface}>
      <svg
        className={`canvas cursor-${cursor} ${tool === "probe" ? "probing" : ""}`}
        aria-label="Schematic"
        onPointerDown={(event) => {
          event.preventDefault();
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          event.currentTarget.setPointerCapture(event.pointerId);
          studio.pointing.down(Screen.press(event));
        }}
        onPointerMove={(event) => {
          studio.pointing.move(Screen.point(event));
        }}
        onPointerUp={(event) => {
          studio.pointing.up(Screen.point(event));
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
        <Grid viewport={viewport} />
        <g
          transform={`translate(${String(viewport.x)} ${String(viewport.y)}) scale(${String(viewport.scale())})`}
          style={{ "--scale": widthScale }}
        >
          <Wiring sheet={sheet} selection={selection} />
          <PlacedParts sheet={sheet} selection={selection} layer="lines" />
          <OpenPinMarks sheet={sheet} />
          <PlacedParts sheet={sheet} selection={selection} layer="letters" />
          <Marks sheet={sheet} selection={selection} />
          <ValueMarks sheet={sheet} shown={viewport.zoom >= LEAST_ZOOM} />
          <Overlay sheet={sheet} />
        </g>
      </svg>
      <ValuesNote sheet={sheet} />
      <ValueTip sheet={sheet} viewport={viewport} />
      <OfferBar sheet={sheet} viewport={viewport} />
      <ContextMenu />
      <HintLine />
    </div>
  );
}
