import { memo } from "react";

import type { Catalog } from "../model/Catalog";
import type { Component } from "../model/Design";
import { PartText } from "../model/PartText";
import type { Layer } from "./SymbolStrokes";
import { SymbolStrokes } from "./SymbolStrokes";

/**
 * One placed component: its symbol, name and main value. With a `layer`, only its lines or only its letters, so that
 * what stands between them does not cover a letter.
 */
export const PlacedPart = memo(function PlacedPart(props: {
  catalog: Catalog;
  component: Component;
  /** Whether its name and values stand left of it. */
  left?: boolean;
  /** How far its name and its values are pushed off pins, as {@link PartText.placed} found. */
  nameSteps?: number | undefined;
  valueSteps?: number | undefined;
  layer?: Layer | undefined;
  state: string;
}) {
  const { catalog, component, left, nameSteps, valueSteps, layer } = props;
  const part = catalog.part(component.part);
  const shape = catalog.symbolOf(component);
  if (part === undefined || shape === undefined) {
    return null;
  }
  const push =
    nameSteps === undefined || valueSteps === undefined ? undefined : { name: nameSteps, values: valueSteps };
  const { name, values } = PartText.of(component, catalog, left, push);
  const lettered = layer !== "lines";
  return (
    <g className={`symbol ${layer === "letters" ? "lettering" : "placed"} ${props.state}`} data-name={component.name}>
      <SymbolStrokes shape={shape} orientation={component} at={component.at} layer={layer} />
      {lettered ? (
        <>
          <text className={`name ${name.anchor}`} x={name.x} y={name.y}>
            {name.text}
          </text>
          {values.map((value, place) => (
            <text key={place} className={`value ${value.anchor}`} x={value.x} y={value.y}>
              {value.text}
            </text>
          ))}
        </>
      ) : null}
    </g>
  );
});
