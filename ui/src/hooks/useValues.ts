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
  const set = useView((state) => state.values);
  const live = useView((state) => state.liveValues);
  const results = useView((state) => States.active(state)?.results);
  return useMemo(() => {
    const result = Results.operatingOf(results);
    return SheetValues.of(sheet, result, SheetValues.shown(set, live, result.moment !== undefined));
  }, [sheet, results, set, live]);
}

/** How often the values of a model are asked for while they are read, in milliseconds. */
const AGAIN = 250;

/** What is shown of a part, and how to stop the reading of its values or to ask for it again. */
export interface Device {
  readonly readout: DeviceReadout | undefined;
  readonly act: (what: "Stop" | "Try again") => void;
}

/**
 * What the operating point says of the part of identity `part`, asked again when the run or the project changes, and
 * until the values of its model are there.
 */
export function useDevice(part: string): Device {
  const studio = useStudio();
  const directory = useView((state) => state.active);
  const run = useView((state) => States.active(state)?.results.operating?.run);
  const [held, setHeld] = useState<{ key: string; readout: DeviceReadout | undefined }>();
  const key = JSON.stringify([directory, run, part]);
  // Counts the times the person acted, after which the part is asked about anew.
  const [acted, setActed] = useState(0);
  useEffect(() => {
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = () => {
      void studio.projects.attempt(async () => {
        const readout = await studio.results.device(part);
        if (current) {
          setHeld({ key, readout });
          if (readout?.state === "fetching") {
            timer = setTimeout(ask, AGAIN);
          }
        }
      });
    };
    if (run !== undefined) {
      ask();
    }
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [studio, key, run, part, acted]);
  const act = (what: "Stop" | "Try again") => {
    const done = what === "Stop" ? studio.results.stopValues() : studio.results.readValuesAgain();
    void done.then(() => {
      setActed((times) => times + 1);
    });
  };
  return { readout: run !== undefined && held?.key === key ? held.readout : undefined, act };
}
