import { useStudio, useView } from "../hooks/useStudio";
import type { Catalog } from "../model/Catalog";
import type { Group } from "../model/PaletteSearch";
import { PartEntry } from "./PartEntry";
import { PartGroup } from "./PartGroup";

/** The groups that start open. */
const OPEN = ["Passive", "Sources", "Diodes"];

/** The groups of the palette. */
export function PartList(props: { catalog: Catalog; groups: readonly Group[]; searching: boolean }) {
  const studio = useStudio();
  const tool = useView((state) => state.tool);
  const { catalog, searching } = props;
  return (
    <>
      {props.groups.map((group) => (
        <PartGroup key={group.name} name={group.name} initially={OPEN.includes(group.name)} forced={searching}>
          {group.parts.map((part) => (
            <PartEntry
              key={part.id}
              title={part.title}
              help={part.help}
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
      ))}
    </>
  );
}
