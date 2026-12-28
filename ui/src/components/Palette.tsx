import { Search } from "lucide-react";
import { useMemo, useState } from "react";

import { useStudio, useView } from "../hooks/useStudio";
import { PaletteView } from "../model/PaletteView";
import { Reachable } from "../model/Reachable";
import { States } from "../model/State";
import { Sheet } from "../model/Sheet";
import { Browse } from "./Browse";
import { Joinable } from "./Joinable";
import { SearchHits } from "./SearchHits";
import { Shelved } from "./Shelved";

/** The bar of parts at the left, with its search. */
export function Palette() {
  const studio = useStudio();
  const catalog = useView((state) => state.catalog);
  const design = useView((state) => States.active(state)?.design);
  const from = useView((state) => (state.tool.kind === "wire" ? state.tool.from : undefined));
  const [search, setSearch] = useState("");
  const [marked, setMarked] = useState(0);
  const wire = useMemo(() => {
    if (catalog === undefined || design === undefined || from === undefined) {
      return undefined;
    }
    const found = new Reachable(new Sheet(design, catalog), from);
    return found.side === undefined ? undefined : found;
  }, [catalog, design, from]);
  const hits = useMemo(() => (catalog === undefined ? [] : PaletteView.search(catalog, search)), [catalog, search]);
  const tools = useMemo(() => (catalog === undefined ? [] : PaletteView.tools(catalog, search)), [catalog, search]);
  const apart = PaletteView.apart(hits, wire);
  const found = [...apart.joining, ...apart.others].flatMap((group) => group.found);
  const clear = () => {
    setSearch("");
    setMarked(0);
  };
  return (
    <aside className="palette" aria-label="Parts">
      <label className="search">
        <Search size={14} />
        <input
          type="search"
          placeholder="Search parts"
          title="Search parts ( / )"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setMarked(0);
          }}
          onKeyDown={(event) => {
            const asked = PaletteView.key(event.key, marked, tools.length + found.length);
            if (asked === undefined) {
              return;
            }
            event.preventDefault();
            if (asked.kind === "mark") {
              setMarked(asked.marked);
              return;
            }
            if (asked.kind === "take") {
              const tool = tools[marked];
              const part = found[marked - tools.length]?.part;
              if (tool !== undefined) {
                studio.pointing.hold(tool.tool);
              } else if (part !== undefined) {
                studio.pointing.hold(PaletteView.taken(studio.store.get().tool, part, wire));
              }
            }
            event.currentTarget.blur();
            clear();
          }}
        />
      </label>
      <div className="palette-scroll">
        {catalog === undefined ? (
          <p className="hint">Reading the parts from Piperine…</p>
        ) : (
          <>
            {wire === undefined ? null : <Joinable wire={wire} />}
            {search === "" ? <Shelved catalog={catalog} wire={wire} /> : null}
            <div className="browse">
              {search === "" ? null : (
                <SearchHits
                  catalog={catalog}
                  tools={tools}
                  apart={apart}
                  wire={wire}
                  tool={marked < tools.length ? marked : undefined}
                  marked={found[marked - tools.length]?.part.id}
                  taken={clear}
                />
              )}
              {/* Kept while a search hides it, so that the group a person opened stays open. */}
              <div hidden={search !== ""}>
                <Browse catalog={catalog} wire={wire} />
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
