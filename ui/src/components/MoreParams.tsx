import { useState } from "react";

import type { ParamList } from "../model/ParamList";
import type { Params } from "../model/Design";
import { ParamField } from "./ParamField";
import { DisclosureButton } from "./Disclosure";
import { SearchField } from "./SearchField";

/** How many of the others are listed at once; a search narrows them. */
const SHOWN = 60;

/** The params that are not common, closed until asked for, with a search. */
export function MoreParams(props: { list: ParamList; values: Params; commit: (name: string, value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const found = open ? props.list.found(search) : [];
  const count = props.list.others.length;
  if (count === 0) {
    return null;
  }
  return (
    <div className="more">
      <DisclosureButton
        open={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        All parameters ({count})
      </DisclosureButton>
      {open ? (
        <>
          <SearchField
            aria-label="Search parameters"
            placeholder="Search by name or meaning"
            value={search}
            change={setSearch}
          />
          {found.slice(0, SHOWN).map((param) => (
            <ParamField
              key={param.name}
              param={param}
              value={props.values[param.name] ?? ""}
              commit={(value) => {
                props.commit(param.name, value);
              }}
            />
          ))}
          {found.length > SHOWN ? <p className="hint">{found.length - SHOWN} more: type to narrow.</p> : null}
        </>
      ) : null}
    </div>
  );
}
