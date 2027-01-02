import { memo } from "react";

import { useValues } from "../hooks/useValues";
import type { Sheet } from "../model/Sheet";
import type { Box } from "../model/Geometry";
import { SheetValues, type SheetValue } from "../model/SheetValues";

/** One value, drawn again only when what it shows changes. */
const ValueMark = memo(function ValueMark(props: { value: SheetValue }) {
  const { key, measures, colour, stale, text, told, at } = props.value;
  return at === undefined ? null : (
    <text
      className={`sheet-value ${measures} ${colour ?? ""}${stale === true ? " stale" : ""}${told === undefined ? "" : " told"}`}
      x={at.x}
      y={at.y}
      data-value={key}
    >
      {told === undefined ? null : <title>{told}</title>}
      {text}
    </text>
  );
});

/** The values of the operating point written on the sheet. */
export const ValueMarks = memo(function ValueMarks(props: { sheet: Sheet; shown: boolean; frame?: Box }) {
  const written = useValues(props.sheet);
  if (!props.shown) {
    return null;
  }
  const values = props.frame === undefined ? written.values : SheetValues.framed(written.values, props.frame);
  return (
    <g className={written.stale ? "sheet-values stale" : "sheet-values"}>
      {values.map((value) => (
        <ValueMark key={value.key} value={value} />
      ))}
    </g>
  );
});
