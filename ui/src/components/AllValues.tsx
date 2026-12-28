import { ChevronRight } from "lucide-react";
import { useState } from "react";

import { DeviceRows } from "../model/DeviceRows";
import type { DeviceReadout } from "../model/ResultAnswers";
import { ModelList } from "./ModelList";

/** Every value the model reports, closed until asked for, with a search. */
export function AllValues(props: { readout: DeviceReadout }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { all, inside, state } = props.readout;
  const waiting = state !== "ready";
  const count = all.length + inside.length;
  return (
    <div className="more">
      <button
        type="button"
        className="group"
        aria-expanded={open}
        disabled={waiting}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <ChevronRight size={13} />
        {waiting ? "All values" : `All values (${String(count)})`}
      </button>
      {open && !waiting ? (
        <>
          <input
            type="search"
            aria-label="Search values"
            placeholder="Search by name or meaning"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
          <ModelList title="Inside the series resistances" values={DeviceRows.found(inside, search)} />
          <ModelList title="Everything the model reports" values={DeviceRows.found(all, search)} />
        </>
      ) : null}
    </div>
  );
}
