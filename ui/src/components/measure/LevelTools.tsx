import { Rows3 } from "lucide-react";

import { useChange } from "../../hooks/useCard";
import type { Curve } from "../../model/Curve";
import { FORM_TITLES, Levels, NUMBER_FORMS } from "../../model/Levels";
import { Plot } from "../../model/Plot";
import type { Signal } from "../../model/ResultAnswers";

/** Of a bus in the legend: the form its value is written in, and its bits as tracks of their own. */
export function LevelTools(props: { curve: Curve; name: string; signal: Signal }) {
  const change = useChange();
  const { curve, name, signal } = props;
  const bits = signal.bits ?? 1;
  if (bits <= 1) {
    return null;
  }
  return (
    <>
      <select
        aria-label={`Form of ${name}`}
        value={curve.form ?? "hex"}
        onChange={(event) => {
          const form = NUMBER_FORMS.find((each) => each === event.target.value);
          if (form !== undefined) {
            change((plot) => Plot.formed(plot, curve, form));
          }
        }}
      >
        {NUMBER_FORMS.map((form) => (
          <option key={form} value={form}>
            {FORM_TITLES[form]}
          </option>
        ))}
      </select>
      {signal.states !== undefined ? null : (
        <button
          type="button"
          className="tool"
          aria-label={`Show the bits of ${name}`}
          title="Show its bits"
          onClick={() => {
            change((plot) => Plot.unfolded(plot, curve, Levels.taken(Levels.read(name, signal), bits)));
          }}
        >
          <Rows3 size={12} />
        </button>
      )}
    </>
  );
}
