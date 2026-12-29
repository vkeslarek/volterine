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
    <g className={written.stale ? "sheet-values stale" : "sheet-values"}>
      {written.values.map(({ key, measures, colour, stale, text, at }) =>
        at === undefined ? null : (
          <text
            key={key}
            className={`sheet-value ${measures} ${colour ?? ""}${stale === true ? " stale" : ""}`}
            x={at.x}
            y={at.y}
            data-value={key}
          >
            {text}
          </text>
        ),
      )}
    </g>
  );
}
