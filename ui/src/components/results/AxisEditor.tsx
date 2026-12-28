import { useState } from "react";

import { useStudio } from "../../hooks/useStudio";
import { AxisForm, type AxisSide } from "../../model/AxisForm";
import type { PanePicture } from "../../plot/Picture";

/** The axis being typed: of a pane, the scale or one side. */
export interface EditedAxis {
  readonly pane: number;
  readonly side: AxisSide;
}

/** The range of an axis as text, and whether it is logarithmic. */
export function AxisEditor(props: { edited: EditedAxis; panes: readonly PanePicture[]; close: () => void }) {
  const studio = useStudio();
  const view = AxisForm.of(props.panes[props.edited.pane], props.edited.side);
  const [from, setFrom] = useState(view?.from ?? "");
  const [to, setTo] = useState(view?.to ?? "");
  const [logarithmic, setLogarithmic] = useState(view?.logarithmic ?? false);
  const [refused, setRefused] = useState<string | undefined>(undefined);
  if (view === undefined) {
    return null;
  }
  return (
    <form
      className="axis-editor"
      aria-label="Axis range"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          props.close();
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        const typed = AxisForm.read(from, to, logarithmic);
        if (typeof typed === "string") {
          setRefused(typed);
          return;
        }
        studio.results.change((plot) => AxisForm.applied(plot, props.edited.side, view.unit, typed));
        props.close();
      }}
    >
      <label>
        from
        <input
          autoFocus
          value={from}
          onChange={(event) => {
            setFrom(event.target.value);
          }}
        />
      </label>
      <label>
        to
        <input
          value={to}
          onChange={(event) => {
            setTo(event.target.value);
          }}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={logarithmic}
          onChange={(event) => {
            setLogarithmic(event.target.checked);
            setRefused(undefined);
          }}
        />
        logarithmic
      </label>
      {refused === undefined ? null : <p role="alert">{refused}</p>}
      <div className="row">
        <button type="submit" className="primary">
          Set
        </button>
        <button type="button" onClick={props.close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
