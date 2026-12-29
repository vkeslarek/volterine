import { useState } from "react";

import type { Catalog } from "../model/Catalog";
import type { Reachable } from "../model/Reachable";
import { PaletteView, type Fold, type Group, type Open, type Section } from "../model/PaletteView";
import { PaletteEntry } from "./PaletteEntry";
import { PartGroup } from "./PartGroup";
import { TypeSign } from "./TypeSign";

/**
 * The parts by the type of wire they work with, one group open at a time; a wire in hand leaves those it can end on, and
 * has a group of its own type open until the person opens another.
 */
export function Browse(props: { catalog: Catalog; wire: Reachable | undefined }) {
  const { catalog, wire } = props;
  const sections = PaletteView.sections(catalog, wire);
  const type = wire?.side?.type;
  // What the person opened with each type of wire in hand, and with none.
  const [chosen, setChosen] = useState<Readonly<Record<string, Open>>>({});
  const open = chosen[type?.id ?? ""] ?? PaletteView.opened(sections, type);
  const setOpen = (next: Open) => {
    setChosen({ ...chosen, [type?.id ?? ""]: next });
  };
  const parts = (group: Group, inside: string | undefined) => (
    <PartGroup
      key={group.name}
      name={group.name}
      open={open.group === group.name}
      toggle={() => {
        setOpen({ fold: inside, group: open.group === group.name ? undefined : group.name });
      }}
    >
      {entries(group)}
    </PartGroup>
  );
  const fold = (each: Fold) =>
    each.folded ? (
      <PartGroup
        key={each.name}
        name={each.name}
        folding
        open={open.fold === each.name}
        toggle={() => {
          setOpen({ fold: open.fold === each.name ? undefined : each.name, group: undefined });
        }}
      >
        {each.groups.map((group) => parts(group, each.name))}
      </PartGroup>
    ) : (
      each.groups.map((group) => parts(group, undefined))
    );
  const entries = (group: Group) =>
    group.parts.map((part) => <PaletteEntry key={part.id} catalog={catalog} part={part} wire={wire} />);
  // A heading whose one group has its own name needs no second line to open.
  const alone = (each: Section) => each.folds.length === 1 && each.folds[0]?.name === each.title;
  const section = (each: Section) => (
    <div key={each.title} role="group" aria-label={each.title}>
      <h2 className="section">
        <TypeSign type={each.type} sign={each.sign} />
        {each.title}
      </h2>
      {alone(each) ? (
        <div className="parts">{each.folds.flatMap((only) => only.groups).flatMap(entries)}</div>
      ) : (
        each.folds.map(fold)
      )}
    </div>
  );
  return <>{sections.map(section)}</>;
}
