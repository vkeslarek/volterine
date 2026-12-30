import { Maximize, Minus, Plus } from "lucide-react";

import { useStudio, useView } from "../hooks/useStudio";

/** How much one press of − or + changes the zoom. */
const STEP = 1.25;

/** The zoom of the sheet, with the buttons that change it about the middle and fit the drawing. */
export function ZoomControl(props: { zoom: number }) {
  const studio = useStudio();
  const [width, height] = useView((state) => state.area);
  const zoom = (factor: number) => {
    studio.pointing.zoom([width / 2, height / 2], factor);
  };
  return (
    <span className="zoom" role="group" aria-label="Zoom">
      <button
        className="icon"
        type="button"
        aria-label="Zoom out"
        title="Zoom out (wheel)"
        onClick={() => {
          zoom(1 / STEP);
        }}
      >
        <Minus size={14} />
      </button>
      <span className="mono">{Math.round(props.zoom * 100)} %</span>
      <button
        className="icon"
        type="button"
        aria-label="Zoom in"
        title="Zoom in (wheel)"
        onClick={() => {
          zoom(STEP);
        }}
      >
        <Plus size={14} />
      </button>
      <button
        className="icon"
        type="button"
        aria-label="Fit the drawing"
        title="Fit the drawing (F)"
        onClick={() => {
          studio.editing.fit();
        }}
      >
        <Maximize size={14} />
      </button>
    </span>
  );
}
