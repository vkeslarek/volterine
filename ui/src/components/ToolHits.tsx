import { useStudio } from "../hooks/useStudio";
import type { Catalog } from "../model/Catalog";
import type { Named } from "../model/PaletteView";
import { PartEntry } from "./PartEntry";

/** The tools a search names, taken here as by their own buttons. */
export function ToolHits(props: {
  catalog: Catalog;
  tools: readonly Named[];
  marked: number | undefined;
  taken: () => void;
}) {
  const studio = useStudio();
  return (
    <div className="parts">
      {props.tools.map((each, place) => (
        <PartEntry
          key={each.title}
          title={each.title}
          shape={each.symbol === undefined ? undefined : props.catalog.symbol(each.symbol)}
          active={false}
          marked={props.marked === place}
          take={() => {
            studio.pointing.hold(each.tool);
            props.taken();
          }}
        />
      ))}
    </div>
  );
}
