/** The colours of the voltages of a live run, as the sheet and its legend show them. */

import { useMemo } from "react";

import type { Selection } from "../model/Keys";
import { Results } from "../model/Results";
import type { Sheet } from "../model/Sheet";
import { States } from "../model/State";
import { VoltColours, type Volts } from "../model/VoltColours";
import { useView } from "./useStudio";

/** The wires of `sheet` in colour and the scale they are read by; nothing while the switch is off. */
export function useVolts(sheet: Sheet, selection: Selection): Volts {
  const on = useView((state) => state.volts);
  const results = useView((state) => States.active(state)?.results);
  return useMemo(
    () => VoltColours.of(sheet, on ? Results.operatingOf(results).moment : undefined, selection),
    [sheet, on, results, selection],
  );
}
