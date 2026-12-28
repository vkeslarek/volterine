import { useMemo } from "react";

import { useStudio, useView } from "../hooks/useStudio";
import { useSheetSurface } from "../hooks/useSheetSurface";
import { Keys } from "../model/Keys";
import { Screen } from "../model/Screen";
import { SheetPreview } from "../model/SheetPreview";
import { States } from "../model/State";
import { Grid } from "./Grid";
import { Marks } from "./Marks";
import { Overlay } from "./Overlay";
import { PlacedPart } from "./Parts";
import { Welcome } from "./Welcome";
import { Wiring } from "./Wiring";

/** The drawing of the project in view. */
export function SheetView() {
  const studio = useStudio();
  const catalog = useView((state) => state.catalog);
  const tab = useView((state) => States.active(state));
  const tool = useView((state) => state.tool.kind);
  const gesture = useView((state) => state.gesture);
  const onConnector = useView((state) => state.onConnector);
  const surface = useSheetSurface();
  const by = gesture?.kind === "move" ? gesture.by : undefined;
  const design = tab?.design;
  const chosen = tab?.selection;
  const view = useMemo(
    () =>
      catalog === undefined || design === undefined || chosen === undefined
        ? undefined
        : SheetPreview.of(design, chosen, catalog, by),
    [catalog, design, chosen, by],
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
  const cursor = gesture?.kind === "pan" ? "pan" : onConnector && tool !== "place" ? "connect" : tool;
  return (
    <div className="sheet" ref={surface}>
      <svg
        className={`canvas cursor-${cursor}`}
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
        <g transform={`translate(${String(viewport.x)} ${String(viewport.y)}) scale(${String(viewport.scale())})`}>
          <Wiring sheet={sheet} selection={selection} />
          {sheet.design.components.map((component) => (
            <PlacedPart
              key={component.name}
              catalog={catalog}
              component={component}
              state={selection.has(Keys.component(component)) ? "selected" : ""}
            />
          ))}
          <Marks sheet={sheet} selection={selection} />
          <Overlay sheet={sheet} />
        </g>
      </svg>
    </div>
  );
}
