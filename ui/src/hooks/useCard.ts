/** Which plot of the board a component stands in, so that what it does changes that plot. */

import { createContext, useCallback, useContext } from "react";

import type { PlotState } from "../model/Plot";
import { useStudio } from "./useStudio";

/** The number of the plot above. */
export const CardContext = createContext<number>(0);

/** The number of the plot above. */
export function useCard(): number {
  return useContext(CardContext);
}

/** Changes what the plot above shows, as the person asked. */
export function useChange(): (change: (plot: PlotState) => PlotState) => void {
  const studio = useStudio();
  const id = useCard();
  return useCallback(
    (change: (plot: PlotState) => PlotState) => {
      studio.results.change(change, id);
    },
    [studio, id],
  );
}
