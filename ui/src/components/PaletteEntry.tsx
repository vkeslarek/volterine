import { useMemo } from "react";

import { useStudio, useView } from "../hooks/useStudio";
import type { Catalog, Part } from "../model/Catalog";
import { PaletteView } from "../model/PaletteView";
import type { Reachable } from "../model/Reachable";
import { Shelves } from "../model/Shelf";
import { PartEntry } from "./PartEntry";

/** A part of the catalog in the palette: taken in hand, or onto the wire in hand, and starred. */
export function PaletteEntry(props: {
  catalog: Catalog;
  part: Part;
  wire?: Reachable | undefined;
  why?: string | undefined;
  marked?: boolean;
}) {
  const studio = useStudio();
  const { catalog, part, wire } = props;
  const active = useView((state) => state.tool.kind === "place" && state.tool.part === part.id);
  const starred = useView((state) => state.shelf.starred.includes(part.id));
  const shape = useMemo(() => catalog.glyphOf(part), [catalog, part]);
  return (
    <PartEntry
      title={part.title}
      help={part.help}
      why={props.why}
      marked={props.marked ?? false}
      shape={shape}
      active={active}
      take={() => {
        studio.store.set({ tool: PaletteView.taken(studio.store.get().tool, part, wire), dragging: true });
      }}
      star={{
        starred,
        toggle: () => {
          studio.store.set({ shelf: Shelves.starred(studio.store.get().shelf, part.id) });
        },
      }}
    />
  );
}
