import { useMemo } from "react";

import { useStudio, useView } from "../hooks/useStudio";
import { useSheetSurface } from "../hooks/useSheetSurface";
import { Gestures } from "../model/Gesture";
import { Keys } from "../model/Keys";
import { Screen } from "../model/Screen";
import { SheetPreview } from "../model/SheetPreview";
import { States } from "../model/State";
import { ContextMenu } from "./ContextMenu";
import { Grid } from "./Grid";
import { HintLine } from "./HintLine";
import { Marks } from "./Marks";
import { OfferBar } from "./OfferBar";
import { OpenPinMarks } from "./OpenPinMarks";
import { Overlay } from "./Overlay";
import { PlacedPart } from "./Parts";
import { PartText } from "../model/PartText";
import { ValueMarks } from "./ValueMarks";
import { ValuesNote } from "./ValuesNote";
import { ValueTip } from "./ValueTip";
import { Welcome } from "./Welcome";
import { Wiring } from "./Wiring";

/** The drawing of the project in view. */
export function SheetView() {
  const studio = useStudio();
  const catalog = useView((state) => state.catalog);
  const tab = useView((state) => States.active(state));
  const tool = useView((state) => state.tool.kind);
  const gesture = useView((state) => state.gesture);
  // Panning and boxing change nothing of the drawing: only a drag of parts or wires is previewed.
  const drag = useView((state) => Gestures.drag(state.gesture));
  const onConnector = useView((state) => state.onConnector);
  const surface = useSheetSurface();
  const design = tab?.design;
  const chosen = tab?.selection;
  const view = useMemo(
    () =>
      catalog === undefined || design === undefined || chosen === undefined
        ? undefined
        : SheetPreview.of(design, chosen, catalog, drag),
    [catalog, design, chosen, drag],
  );
  if (view === undefined || tab === undefined || catalog === undefined) {
    return (
      <div className="sheet" ref={surface}>
        <Welcome />
      </div>
    );
  }
  const { sheet, selection } = view;
  const { viewport } = tab;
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
          style={{ "--scale": viewport.scale() }}
        >
          <Wiring sheet={sheet} selection={selection} />
          {sheet.design.components.map((component) => (
            <PlacedPart
              key={component.name}
              catalog={catalog}
              component={component}
              left={PartText.leftward(sheet, component.id)}
              state={selection.has(Keys.component(component)) ? "selected" : ""}
            />
          ))}
          <OpenPinMarks sheet={sheet} />
          <Marks sheet={sheet} selection={selection} />
          <ValueMarks sheet={sheet} zoom={viewport.zoom} />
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
