import { memo } from "react";

import type { Catalog } from "../model/Catalog";
import type { Component } from "../model/Design";
import { PartText } from "../model/PartText";
import { SymbolStrokes } from "./SymbolStrokes";

/** One placed component: its symbol, name and main value. */
export const PlacedPart = memo(function PlacedPart(props: { catalog: Catalog; component: Component; state: string }) {
  const { catalog, component } = props;
  const part = catalog.part(component.part);
  const shape = catalog.symbolOf(component);
  if (part === undefined || shape === undefined) {
    return null;
  }
  const { name, values } = PartText.of(component, catalog);
  const across = name.middle ? " middle" : "";
  return (
    <g className={`symbol placed ${props.state}`} data-name={component.name}>
      <SymbolStrokes shape={shape} orientation={component} at={component.at} />
      <text className={`name${across}`} x={name.x} y={name.y}>
        {name.text}
      </text>
      {values.map((value, place) => (
        <text key={place} className={`value${across}`} x={value.x} y={value.y}>
          {value.text}
        </text>
      ))}
    </g>
  );
});
