import type { Catalog } from "../model/Catalog";
import type { Hits } from "../model/PaletteView";
import type { Reachable } from "../model/Reachable";
import { PaletteEntry } from "./PaletteEntry";

/** What a search found, the group of the best first. */
export function SearchHits(props: {
  catalog: Catalog;
  hits: readonly Hits[];
  wire: Reachable | undefined;
  marked: string | undefined;
}) {
  if (props.hits.length === 0) {
    return <p className="hint">No part answers this.</p>;
  }
  return (
    <>
      {props.hits.map((group) => (
        <section key={group.name}>
          <h2 className="section">{group.name}</h2>
          <div className="parts">
            {group.found.map(({ part, why }) => (
              <PaletteEntry
                key={part.id}
                catalog={props.catalog}
                part={part}
                wire={props.wire}
                why={why}
                marked={props.marked === part.id}
              />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
