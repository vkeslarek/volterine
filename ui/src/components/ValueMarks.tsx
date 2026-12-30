import { memo } from "react";

import { useValues } from "../hooks/useValues";
import type { Sheet } from "../model/Sheet";

/** The values of the operating point written on the sheet. */
export const ValueMarks = memo(function ValueMarks(props: { sheet: Sheet; shown: boolean }) {
  const written = useValues(props.sheet);
  if (!props.shown) {
    return null;
  }
  return (
    <g className={written.stale ? "sheet-values stale" : "sheet-values"}>
      {written.values.map(({ key, measures, colour, stale, text, told, at }) =>
        at === undefined ? null : (
          <text
            key={key}
            className={`sheet-value ${measures} ${colour ?? ""}${stale === true ? " stale" : ""}${told === undefined ? "" : " told"}`}
            x={at.x}
            y={at.y}
            data-value={key}
          >
            {told === undefined ? null : <title>{told}</title>}
            {text}
          </text>
        ),
      )}
    </g>
  );
});
