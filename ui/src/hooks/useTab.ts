/** The project in view, for what does not look at it through its view. */

import { useShallow } from "zustand/react/shallow";

import { States, type Drawn } from "../model/State";
import { useView } from "./useStudio";

/**
 * The project in view, or none. It does not change when only the view of its sheet moves: a turn of the zoom renders
 * again what draws the view, and no panel beside it.
 */
export function useTab(): Drawn | undefined {
  return useView(
    useShallow((state) => {
      const tab = States.active(state);
      return tab === undefined ? undefined : { ...tab, viewport: undefined };
    }),
  );
}
