import type { Point } from "../model/Geometry";
import { Sheet } from "../model/Sheet";
import type { Tool } from "../model/Tool";
import { Tying } from "../model/Tying";
import { OpenPins } from "../model/OpenPins";
import { NetLabel } from "./NetLabel";
import { OpenPinMarks } from "./OpenPinMarks";
import { PlacedPart } from "./Parts";
import { PinGlyph } from "./PinGlyph";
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
    const component =
      tool.tie === undefined ? sheet.newComponent(part, at, tool) : Tying.component(sheet, part, tool.tie, at, tool);
    if (component === undefined) {
      return null;
    }
    const legs = tool.tie === undefined ? [] : sheet.route(tool.tie.from, at, false);
    return (
      <g className="ghost">
        {legs.map((leg) => (
          <line key={leg.join()} className="wire drawing" x1={leg[0]} y1={leg[1]} x2={leg[2]} y2={leg[3]} />
        ))}
        <PlacedPart catalog={catalog} component={component} layer="lines" state="" />
        {catalog.terminals(component).map((terminal) => {
          const pin = OpenPins.mark(terminal, catalog.data.wireTypes);
          return <PinGlyph key={pin.id} pin={pin} type={catalog.data.wireTypes.of(pin.wireType)} />;
        })}
        <PlacedPart catalog={catalog} component={component} layer="letters" state="" />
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
  if (tool.kind === "paste") {
    const held = new Sheet(tool.fragment.placedAt(at), catalog);
    return (
      <g className="ghost">
        {held.design.components.map((component) => (
          <PlacedPart key={component.name} catalog={catalog} component={component} layer="lines" state="" />
        ))}
        <Wiring sheet={held} selection={new Set()} />
        <OpenPinMarks sheet={held} />
        {held.design.components.map((component) => (
          <PlacedPart key={component.name} catalog={catalog} component={component} layer="letters" state="" />
        ))}
      </g>
    );
  }
  return null;
}
