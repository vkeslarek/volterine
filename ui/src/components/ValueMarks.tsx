import { useValues } from "../hooks/useValues";
import type { Sheet } from "../model/Sheet";
import { LEAST_ZOOM } from "../model/SheetValues";

/** The values of the operating point written on the sheet. */
export function ValueMarks(props: { sheet: Sheet; zoom: number }) {
  const written = useValues(props.sheet);
  if (props.zoom < LEAST_ZOOM) {
    return null;
  }
  return (
    <g className={written.stale ? "readings stale" : "readings"}>
      {written.values.map(({ key, measures, text, at }) =>
        at === undefined ? null : (
          <text key={key} className={`reading ${measures}`} x={at.x} y={at.y} data-reading={key}>
            {text}
          </text>
        ),
      )}
    </g>
  );
}
