import { Peaks, type Hiding } from "../../model/Peaks";
import { useChange } from "../../hooks/useCard";

/** The line that says peaks hide the rest of a plot, or are cut from it, with the way there and back. */
export function PeaksNote(props: { hiding: readonly Hiding[] }) {
  const change = useChange();
  const said = Peaks.said(props.hiding);
  if (said === undefined) {
    return null;
  }
  return (
    <p className="peaks-note" role="note">
      <span>{said.words}</span>
      <button
        type="button"
        onClick={() => {
          change((plot) => Peaks.toggled(plot, said.which, said.cut));
        }}
      >
        {said.cut ? "Show them" : "Show without them"}
      </button>
    </p>
  );
}
