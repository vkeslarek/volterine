import { memo } from "react";

import { useView } from "../hooks/useStudio";
import { OpenPins } from "../model/OpenPins";
import type { Sheet } from "../model/Sheet";
import { States } from "../model/State";
import { PinGlyph } from "./PinGlyph";

/** The marks of the open pins of a drawing, those with a problem stressed. */
export const OpenPinMarks = memo(function OpenPinMarks(props: { sheet: Sheet }) {
  const issues = useView((state) => States.active(state)?.issues);
  const inTheWay = useView((state) => States.active(state)?.inTheWay);
  const types = props.sheet.catalog.data.wireTypes;
  return (
    <>
      {OpenPins.of(props.sheet, [...(inTheWay ?? []), ...(issues ?? [])]).map((pin) => (
        <PinGlyph key={pin.id} pin={pin} type={types.of(pin.wireType)} />
      ))}
    </>
  );
});
