import { useView } from "../hooks/useStudio";
import { Sheet } from "../model/Sheet";
import { States } from "../model/State";
import { Overview } from "./Overview";
import { PlotButton } from "./PlotButton";
import { QuickBar } from "./QuickBar";
import { Selected } from "./Selected";
import { SupplyRow } from "./SupplyRow";

/** The panel at the right. */
export function Properties() {
  const catalog = useView((state) => state.catalog);
  const tab = useView((state) => States.active(state));
  const chosen = catalog !== undefined && tab !== undefined && tab.selection.size > 0;
  return (
    <aside className="properties" aria-label="Properties">
      <QuickBar />
      {catalog === undefined ? null : <SupplyRow catalog={catalog} />}
      <div className="properties-body">
        <h2>Properties</h2>
        {chosen ? <Selected sheet={new Sheet(tab.design, catalog)} selection={tab.selection} /> : <Overview />}
        <PlotButton />
      </div>
    </aside>
  );
}
