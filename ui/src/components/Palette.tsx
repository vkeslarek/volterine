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
  const found = hits.flatMap((group) => group.found);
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
          placeholder="Search parts  ( / )"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setMarked(0);
          }}
          onKeyDown={(event) => {
            const asked = PaletteView.key(event.key, marked, found.length);
            if (asked === undefined) {
              return;
            }
            event.preventDefault();
            if (asked.kind === "mark") {
              setMarked(asked.marked);
              return;
            }
            const taken = asked.kind === "take" ? found[marked] : undefined;
            if (taken !== undefined) {
              studio.store.set({ tool: PaletteView.taken(studio.store.get().tool, taken.part, wire) });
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
                <SearchHits catalog={catalog} hits={hits} wire={wire} marked={found[marked]?.part.id} />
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
