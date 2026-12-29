import { Minus, MoveHorizontal, MoveVertical, Plus } from "lucide-react";

import { useStudio } from "../../hooks/useStudio";
import { PlotGestures, type Zone } from "../../model/PlotGestures";
import type { Extents } from "../../model/PlotLimits";
import type { PanePicture } from "../../plot/Picture";

/** How much one press of a button magnifies. */
const MORE = 1.6;
/** And how much one of the other button shows more. */
const LESS = 1 / MORE;

/** The buttons of one axis: less, more, and all of it. */
export function AxisTools(props: {
  view: PanePicture;
  side: Exclude<Zone, "frame">;
  name: string;
  data: Extents;
  place: { left: number; top?: number };
}) {
  const studio = useStudio();
  const { view, side, name, data } = props;
  const step = (factor: number) => {
    studio.results.change((plot) => PlotGestures.stepped(plot, view, side, factor, data));
  };
  const Fit = side === "x" ? MoveHorizontal : MoveVertical;
  return (
    <div
      className="axis-tools"
      style={props.place}
      role="group"
      aria-label={`Scale of ${name}`}
      onKeyDown={(event) => {
        const share = PlotGestures.arrow(side, event.key);
        if (share !== undefined) {
          event.preventDefault();
          event.stopPropagation();
          studio.results.change((plot) => PlotGestures.nudged(plot, view, side, share, data));
        }
      }}
    >
      <button
        type="button"
        title="Show more (wheel over the axis)"
        aria-label={`Zoom out of ${name}`}
        onClick={() => {
          step(LESS);
        }}
      >
        <Minus size={12} />
      </button>
      <button
        type="button"
        title="Magnify (wheel over the axis, or drag along it)"
        aria-label={`Zoom in on ${name}`}
        onClick={() => {
          step(MORE);
        }}
      >
        <Plus size={12} />
      </button>
      <button
        type="button"
        title="Fit this axis (double-click the axis to type it)"
        aria-label={`Fit ${name}`}
        onClick={() => {
          studio.results.change((plot) => PlotGestures.fittedAxis(plot, view, side));
        }}
      >
        <Fit size={12} />
      </button>
    </div>
  );
}
