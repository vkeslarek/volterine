import { createContext, useContext } from "react";
import { useStore } from "zustand";

import type { State } from "../model/State";
import type { Studio } from "../model/Studio";

/** The studio of this window. */
export const StudioContext = createContext<Studio | undefined>(undefined);

/** The studio of this window. */
export function useStudio(): Studio {
  const studio = useContext(StudioContext);
  if (studio === undefined) {
    throw new Error("no studio above this component");
  }
  return studio;
}

/** A part of the state, followed. `select` must answer the same value while the state is the same. */
export function useView<Seen>(select: (state: State) => Seen): Seen {
  return useStore(useStudio().store.api, select);
}
