import { useStudio, useView } from "../hooks/useStudio";
import type { Catalog } from "../model/Catalog";
import { TOOLS } from "../model/Tool";
import { PartEntry } from "./PartEntry";

/** Ground and the supplies, always at hand at the top right. */
export function SupplyRow(props: { catalog: Catalog }) {
  const studio = useStudio();
  const tool = useView((state) => state.tool);
  const { catalog } = props;
  return (
    <div className="supply-row" role="group" aria-label="Ground and supplies">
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
    </div>
  );
}
