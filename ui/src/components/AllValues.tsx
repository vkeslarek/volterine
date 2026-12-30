import { useState } from "react";

import { DeviceRows } from "../model/DeviceRows";
import type { DeviceReadout } from "../model/ResultAnswers";
import { ModelList } from "./ModelList";
import { DisclosureButton } from "./Disclosure";
import { SearchField } from "./SearchField";

/** Every value the model reports, closed until asked for, with a search. */
export function AllValues(props: { readout: DeviceReadout }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { all, inside, state } = props.readout;
  const waiting = state !== "ready";
  const count = all.length + inside.length;
  return (
    <div className="more">
      <DisclosureButton
        open={open}
        disabled={waiting}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {waiting ? "All values" : `All values (${String(count)})`}
      </DisclosureButton>
      {open && !waiting ? (
        <>
          <SearchField
            aria-label="Search values"
            placeholder="Search by name or meaning"
            value={search}
            change={setSearch}
          />
          <ModelList title="Inside the series resistances" values={DeviceRows.found(inside, search)} />
          <ModelList title="Everything the model reports" values={DeviceRows.found(all, search)} />
        </>
      ) : null}
    </div>
  );
}
