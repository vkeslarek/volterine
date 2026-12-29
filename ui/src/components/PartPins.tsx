import { memo } from "react";

import type { Catalog } from "../model/Catalog";
import type { Component } from "../model/Design";
import { OpenPins } from "../model/OpenPins";
import { PinGlyph } from "./PinGlyph";

/** The marks of the open pins of one part: drawn again only when the part or what is at its pins changes. */
export const PartPins = memo(function PartPins(props: { catalog: Catalog; component: Component; state: string }) {
  const { catalog, component } = props;
  return (
    <>
      {OpenPins.part(component, catalog, props.state).map((pin) => (
        <PinGlyph key={pin.id} pin={pin} type={catalog.data.wireTypes.of(pin.wireType)} />
      ))}
    </>
  );
});
