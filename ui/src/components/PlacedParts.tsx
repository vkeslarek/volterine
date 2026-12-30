import { memo } from "react";

import { Keys, type Selection } from "../model/Keys";
import { PartText } from "../model/PartText";
import type { Sheet } from "../model/Sheet";
import { PlacedPart } from "./Parts";
import type { Layer } from "./SymbolStrokes";

/** One layer of every part of a drawing. */
export const PlacedParts = memo(function PlacedParts(props: { sheet: Sheet; selection: Selection; layer: Layer }) {
  const { sheet, selection, layer } = props;
  const lines = PartText.placed(sheet);
  return (
    <>
      {sheet.design.components.map((component) => {
        const placed = lines.get(component.id);
        return (
          <PlacedPart
            key={component.name}
            catalog={sheet.catalog}
            component={component}
            left={placed?.name.anchor === "end"}
            nameSteps={placed?.push.name}
            valueSteps={placed?.push.values}
            layer={layer}
            state={selection.has(Keys.component(component)) ? "selected" : ""}
          />
        );
      })}
    </>
  );
});
