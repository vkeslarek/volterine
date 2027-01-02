import { useVolts } from "../hooks/useVolts";
import type { Selection } from "../model/Keys";
import { SheetValues } from "../model/SheetValues";
import type { Sheet } from "../model/Sheet";

/** What the colours of the wires stand for: the voltages at the ends of their scale and at its middle. */
export function VoltLegend(props: { sheet: Sheet; selection: Selection }) {
  const { most } = useVolts(props.sheet, props.selection);
  return most === undefined ? null : (
    <div className="volt-legend mono" role="img" aria-label="Colours of the voltages">
      <span>{SheetValues.volts(-most)}</span>
      <span className="volt-scale" />
      <span>{SheetValues.volts(most)}</span>
    </div>
  );
}
