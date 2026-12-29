import { useView } from "../hooks/useStudio";
import type { Segment } from "../model/Geometry";
import { Operating } from "../model/Operating";
import { Results } from "../model/Results";
import type { Sheet } from "../model/Sheet";
import { SheetValues } from "../model/SheetValues";
import { States } from "../model/State";

/** The value of a net at the operating point, written by its type; nothing when there is none. */
export function NetReading(props: { sheet: Sheet; wire: Segment }) {
  const tab = useView((state) => States.active(state));
  if (tab === undefined) {
    return null;
  }
  const operating = new Operating(props.sheet, Results.operatingOf(tab.results));
  const text = SheetValues.ofWire(props.sheet, operating, props.wire, "panel");
  return text === undefined ? null : (
    <p className={operating.stale ? "hint stale" : "hint"}>At the operating point: {text}</p>
  );
}
