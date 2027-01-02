import { memo, type CSSProperties } from "react";

import { useVolts } from "../hooks/useVolts";
import type { Selection } from "../model/Keys";
import type { Sheet } from "../model/Sheet";
import { VOLT_STEPS } from "../model/VoltColours";

/** One wire, drawn again only when its step of the scale changes. */
const VoltMark = memo(function VoltMark(props: { step: number; d: string }) {
  const { step, d } = props;
  const side = step < 0 ? "negative" : "positive";
  const far: CSSProperties & { "--far": string } = {
    "--far": `${String(Math.round(Math.sqrt(Math.abs(step) / VOLT_STEPS) * 100))}%`,
  };
  return <path className={`wire-volt ${side}`} style={far} d={d} data-volt={step} />;
});

/** The analog wires in the colour of their voltage while a live run is in front. */
export const VoltMarks = memo(function VoltMarks(props: { sheet: Sheet; selection: Selection }) {
  const { wires } = useVolts(props.sheet, props.selection);
  return (
    <>
      {wires.map(({ key, step, d }) => (
        <VoltMark key={key} step={step} d={d} />
      ))}
    </>
  );
});
