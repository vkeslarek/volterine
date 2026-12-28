import { Fragment } from "react";

import { useStudio, useView } from "../hooks/useStudio";
import type { Catalog } from "../model/Catalog";
import type { Group } from "../model/PaletteSearch";
import { TOOLS } from "../model/Tool";
import { PartEntry } from "./PartEntry";
import { PartGroup } from "./PartGroup";

/** The groups that start open. */
const OPEN = ["Passive", "Sources", "Diodes"];

/** The groups of the palette, and the ground and supply symbols. */
export function PartList(props: { catalog: Catalog; groups: readonly Group[]; searching: boolean }) {
  const studio = useStudio();
  const tool = useView((state) => state.tool);
  const { catalog, searching } = props;
  const supplies = searching ? null : (
    <PartGroup name="Ground and supplies" initially forced={false}>
      <PartEntry
        title="Ground"
        shape={catalog.symbol("ground")}
        active={tool.kind === "ground"}
        take={() => {
          studio.store.set({ tool: TOOLS.ground });
        }}
      />
      {catalog.data.supplies.map((supply) => (
        <PartEntry
          key={supply.title}
          title={supply.title}
          shape={catalog.symbol(supply.symbol)}
          active={tool.kind === "supply" && tool.supply === supply}
          take={() => {
            studio.store.set({ tool: { kind: "supply", supply } });
          }}
        />
      ))}
    </PartGroup>
  );
  return (
    <>
      {props.groups.map((group) => (
        <Fragment key={group.name}>
          <PartGroup name={group.name} initially={OPEN.includes(group.name)} forced={searching}>
            {group.parts.map((part) => (
              <PartEntry
                key={part.id}
                title={part.title}
                shape={catalog.symbol(part.symbol)}
                active={tool.kind === "place" && tool.part === part.id}
                take={() => {
                  studio.store.set({
                    tool: { kind: "place", part: part.id, turn: part.turn, mirror: false },
                    dragging: true,
                  });
                }}
              />
            ))}
          </PartGroup>
          {group.name === "Sources" ? supplies : null}
        </Fragment>
      ))}
    </>
  );
}
