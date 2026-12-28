import { Search } from "lucide-react";
import { useState } from "react";

import { useView } from "../hooks/useStudio";
import { PaletteSearch } from "../model/PaletteSearch";
import { PartList } from "./PartList";

/** The bar of parts at the left, with its search. */
export function Palette() {
  const catalog = useView((state) => state.catalog);
  const [search, setSearch] = useState("");
  return (
    <aside className="palette" aria-label="Parts">
      <label className="search">
        <Search size={14} />
        <input
          type="search"
          placeholder="Search parts"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
        />
      </label>
      <div className="palette-scroll">
        {catalog === undefined ? (
          <p className="hint">Reading the parts from Piperine…</p>
        ) : (
          <PartList catalog={catalog} groups={PaletteSearch.groups(catalog, search)} searching={search !== ""} />
        )}
      </div>
    </aside>
  );
}
