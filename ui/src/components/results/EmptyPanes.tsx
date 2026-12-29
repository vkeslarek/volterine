import { useStudio } from "../../hooks/useStudio";
import { Plot } from "../../model/Plot";
import { PlotLayout } from "../../model/PlotLayout";
import type { PanePicture } from "../../plot/Picture";

/** In each pane that shows nothing of its curves, the way back to them. */
export function EmptyPanes(props: { panes: readonly PanePicture[]; places: readonly number[] }) {
  const studio = useStudio();
  return (
    <>
      {PlotLayout.boxes(props.panes, props.places).map(({ place, style }) => (
        <p key={place} className="empty-pane" style={style}>
          <span>Nothing in this view.</span>
          <button
            type="button"
            onClick={() => {
              studio.results.change((plot) => Plot.fitted(plot));
            }}
          >
            Show all
          </button>
        </p>
      ))}
    </>
  );
}
