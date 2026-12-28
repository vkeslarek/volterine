import { ChevronRight } from "lucide-react";
import { useState } from "react";

import { DeviceRows } from "../model/DeviceRows";
import type { ModelValue } from "../model/ResultAnswers";

/** How many are listed at once; a search narrows them. */
const SHOWN = 60;

/** Every value the model reports, closed until asked for, with a search. */
export function AllValues(props: { values: readonly ModelValue[] }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const found = open ? DeviceRows.found(props.values, search) : [];
  return (
    <div className="more">
      <button
        type="button"
        className="group"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <ChevronRight size={13} />
        All values ({props.values.length})
      </button>
      {open ? (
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
          <dl>
            {found.slice(0, SHOWN).map((value) => (
              <div key={value.name} title={value.about}>
                <dt>
                  <code>{value.name}</code>
                </dt>
                <dd>{DeviceRows.number(value.value)}</dd>
              </div>
            ))}
          </dl>
          {found.length > SHOWN ? <p className="hint">{found.length - SHOWN} more: type to narrow.</p> : null}
        </>
      ) : null}
    </div>
  );
}
