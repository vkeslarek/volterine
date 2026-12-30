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
  if (tool.kind === "ground" || tool.kind === "supply") {
    // It stands on the open terminal it takes, ringed, before it is put down.
    const caught = OpenPins.caught(sheet, at);
    const shape = catalog.symbol("ground");
    const taken = caught === undefined ? null : <circle className="caught" cx={caught[0]} cy={caught[1]} r={0.45} />;
    if (tool.kind === "supply") {
      return (
        <g className="ghost">
          {taken}
          <NetLabel catalog={catalog} label={{ name: tool.supply.label, at: caught ?? at }} state="" />
        </g>
      );
    }
    return shape === undefined ? null : (
      <g className="ghost symbol">
        {taken}
        <SymbolStrokes shape={shape} orientation={{ turn: 0, mirror: false }} at={caught ?? at} />
      </g>
    );
  }
  if (tool.kind === "label") {
    return (
      <g className="ghost">
        <NetLabel catalog={catalog} label={{ name: sheet.nextLabel(), at }} state="" />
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
