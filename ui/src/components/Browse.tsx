import { useState } from "react";

import type { Catalog } from "../model/Catalog";
import type { Reachable } from "../model/Reachable";
import { PaletteView, type Fold, type Group, type Section } from "../model/PaletteView";
import { PaletteEntry } from "./PaletteEntry";
import { PartGroup } from "./PartGroup";
import { TypeSign } from "./TypeSign";

/** Which fold and which group are open: one of each. */
interface Open {
  readonly fold: string | undefined;
  readonly group: string | undefined;
}

/** The parts by the type of wire they work with, one group open at a time; a wire in hand leaves those it can end on. */
export function Browse(props: { catalog: Catalog; wire: Reachable | undefined }) {
  const { catalog, wire } = props;
  const sections = PaletteView.sections(catalog, wire);
  // With few parts left by a wire in hand, all of them are in sight.
  const all = wire !== undefined && PaletteView.few(sections);
  const [open, setOpen] = useState<Open>(() => ({ fold: undefined, group: sections[0]?.folds[0]?.groups[0]?.name }));
  const parts = (group: Group, inside: string | undefined) => (
    <PartGroup
      key={group.name}
      name={group.name}
      open={all || open.group === group.name}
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
        open={all || open.fold === each.name}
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
