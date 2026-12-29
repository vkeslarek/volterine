import type { Extents } from "../../model/PlotLimits";
import { PlotLayout } from "../../model/PlotLayout";
import type { PanePicture } from "../../plot/Picture";
import { AxisTools } from "./AxisTools";

/** The buttons of the vertical axes, over the end of each. */
export function PaneTools(props: { panes: readonly PanePicture[]; data: Extents }) {
  return (
    <>
      {PlotLayout.axisEnds(props.panes).map(({ view, side, name, place }) => (
        <AxisTools key={`${name} ${side}`} view={view} side={side} name={name} data={props.data} place={place} />
      ))}
    </>
  );
}
