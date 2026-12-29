import type { Catalog } from "../model/Catalog";
import { PaletteView, type Apart, type Hits, type Named } from "../model/PaletteView";
import type { Reachable } from "../model/Reachable";
import { PaletteEntry } from "./PaletteEntry";
import { ToolHits } from "./ToolHits";

/** What a search found: the tools it names, the parts, apart those the wire cannot join, and those of a param. */
export function SearchHits(props: {
  catalog: Catalog;
  search: string;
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
  if (tools.length === 0 && PaletteView.listed(apart).length === 0) {
    return <p className="hint">No part answers this.</p>;
  }
  const groups = (hits: readonly Hits[]) =>
    hits.map((group) => (
      <section key={group.name}>
        <h2 className="section">{group.name}</h2>
        <div className="parts">
          {group.found.map(({ part, why, through }) => (
            <PaletteEntry
              key={part.id}
              catalog={props.catalog}
              part={part}
              wire={props.wire}
              why={why}
              through={through}
              marked={props.marked === part.id}
              taken={props.taken}
            />
          ))}
        </div>
      </section>
    ));
  return (
    <>
      {PaletteView.onlyParams(tools.length, PaletteView.listed(apart)) ? (
        <p className="hint">Only parameter names match: choose with the arrows.</p>
      ) : null}
      <ToolHits catalog={props.catalog} tools={tools} marked={props.tool} taken={props.taken} />
      {groups(apart.joining)}
      {apart.others.length === 0 ? null : (
        <div className="apart" role="group" aria-label="Not for this wire">
          <p>Not for this wire</p>
          {groups(apart.others)}
        </div>
      )}
      {apart.params.length + apart.paramOthers.length === 0 ? null : (
        <div className="by-param" role="group" aria-label="By a parameter's name">
          <p>{`Has a parameter named “${props.search.trim()}”`}</p>
          {groups(apart.params)}
          {apart.paramOthers.length === 0 ? null : <div className="apart">{groups(apart.paramOthers)}</div>}
        </div>
      )}
    </>
  );
}
