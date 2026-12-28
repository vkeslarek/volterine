import { useView } from "../hooks/useStudio";
import { Readout } from "../model/Readout";

/** At the foot of the sheet: what the keys and the pointer do now. */
export function HintLine() {
  const hint = useView((state) => Readout.hint(state));
  return <p className="hint-line">{hint}</p>;
}
