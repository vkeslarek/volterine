import { useView } from "../hooks/useStudio";
import { Readout } from "../model/Readout";

/** In the status bar: what is being done to the drawing now. */
export function HintLine() {
  const hint = useView((state) => Readout.hint(state));
  return hint === "" ? null : <span className="hint-line">{hint}</span>;
}
