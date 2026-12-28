/** The drawing in view as curves read it. */

import { useMemo } from "react";

import { States } from "../model/State";
import { Subjects } from "../model/Subjects";
import { useView } from "./useStudio";

/** The choices of the drawing in view: every name of a curve is read from here as it is shown. */
export function useSubjects(): Subjects {
  const catalog = useView((state) => state.catalog);
  const design = useView((state) => States.active(state)?.design);
  return useMemo(() => Subjects.of(design, catalog), [design, catalog]);
}
