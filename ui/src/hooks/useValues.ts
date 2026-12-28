/** The operating point as the sheet and the panel show it. */

import { useEffect, useMemo, useState } from "react";

import type { DeviceReadout } from "../model/ResultAnswers";
import { Results } from "../model/Results";
import { SheetValues, type Written } from "../model/SheetValues";
import type { Sheet } from "../model/Sheet";
import { States } from "../model/State";
import { useStudio, useView } from "./useStudio";

/** The values that the switch puts on `sheet`. */
export function useValues(sheet: Sheet): Written {
  const shown = useView((state) => state.values);
  const results = useView((state) => States.active(state)?.results);
  return useMemo(() => SheetValues.of(sheet, Results.operatingOf(results), shown), [sheet, results, shown]);
}

/** What the operating point says of the part of identity `part`, asked again when the run or the project changes. */
export function useDevice(part: string): DeviceReadout | undefined {
  const studio = useStudio();
  const directory = useView((state) => state.active);
  const run = useView((state) => States.active(state)?.results.operating?.run);
  const [held, setHeld] = useState<{ key: string; readout: DeviceReadout | undefined }>();
  const key = JSON.stringify([directory, run, part]);
  useEffect(() => {
    let current = true;
    if (run !== undefined) {
      void studio.projects.attempt(async () => {
        const readout = await studio.results.device(part);
        if (current) {
          setHeld({ key, readout });
        }
      });
    }
    return () => {
      current = false;
    };
  }, [studio, key, run, part]);
  return run !== undefined && held?.key === key ? held.readout : undefined;
}
