import type { Point } from "../model/Geometry";
import { Sheet } from "../model/Sheet";
import type { Tool } from "../model/Tool";
import { NetLabel } from "./NetLabel";
import { PlacedPart } from "./Parts";
import { SymbolStrokes } from "./SymbolStrokes";
import { Wiring } from "./Wiring";

/** What the pointer holds, drawn where a click would lay it. */
export function Ghost(props: { sheet: Sheet; tool: Tool; at: Point }) {
  const { sheet, tool, at } = props;
  const { catalog } = sheet;
  if (tool.kind === "place") {
    const part = catalog.part(tool.part);
    if (part === undefined) {
      return null;
    }
    return (
      <g className="ghost">
        <PlacedPart catalog={catalog} component={sheet.newComponent(part, at, tool)} state="" />
      </g>
    );
  }
  if (tool.kind === "ground") {
    const shape = catalog.symbol("ground");
    return shape === undefined ? null : (
      <g className="ghost symbol">
        <SymbolStrokes shape={shape} orientation={{ turn: 0, mirror: false }} at={at} />
      </g>
    );
  }
  if (tool.kind === "supply" || tool.kind === "label") {
    const name = tool.kind === "supply" ? tool.supply.label : sheet.nextLabel();
    return (
      <g className="ghost">
        <NetLabel catalog={catalog} label={{ name, at }} state="" />
      </g>
    );
  }
  if (tool.kind === "probe") {
    return <circle className="ghost probe-target" cx={at[0]} cy={at[1]} r={0.5} />;
  }
  if (tool.kind === "paste") {
    const held = new Sheet(tool.fragment.placedAt(at), catalog);
    return (
      <g className="ghost">
        {held.design.components.map((component) => (
          <PlacedPart key={component.name} catalog={catalog} component={component} state="" />
        ))}
        <Wiring sheet={held} selection={new Set()} />
      </g>
    );
  }
  return null;
}
