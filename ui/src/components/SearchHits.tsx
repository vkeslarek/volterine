import type { Catalog } from "../model/Catalog";
import type { Apart, Hits, Named } from "../model/PaletteView";
import type { Reachable } from "../model/Reachable";
import { PaletteEntry } from "./PaletteEntry";
import { ToolHits } from "./ToolHits";

/** What a search found: the tools it names, the parts, and apart from them those the wire in hand cannot join. */
export function SearchHits(props: {
  catalog: Catalog;
  tools: readonly Named[];
  apart: Apart;
  wire: Reachable | undefined;
  /** The tool Enter takes. */
  tool: number | undefined;
  /** The part Enter takes. */
  marked: string | undefined;
  taken: () => void;
}) {
  const { tools, apart } = props;
  if (tools.length === 0 && apart.joining.length === 0 && apart.others.length === 0) {
    return <p className="hint">No part answers this.</p>;
  }
  const groups = (hits: readonly Hits[]) =>
    hits.map((group) => (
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
              taken={props.taken}
            />
          ))}
        </div>
      </section>
    ));
  return (
    <>
      <ToolHits catalog={props.catalog} tools={tools} marked={props.tool} taken={props.taken} />
      {groups(apart.joining)}
      {apart.others.length === 0 ? null : (
        <div className="apart" role="group" aria-label="Not for this wire">
          <p>Not for this wire</p>
          {groups(apart.others)}
        </div>
      )}
    </>
  );
}
