import { useValues } from "../hooks/useValues";
import type { Sheet } from "../model/Sheet";

/** Why the sheet shows no value, or shows them greyed. */
export function ValuesNote(props: { sheet: Sheet }) {
  const { note } = useValues(props.sheet);
  return note === undefined ? null : (
    <p className="values-note" role="status">
      {note}
    </p>
  );
}
