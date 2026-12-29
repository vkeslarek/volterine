import { memo } from "react";

import { useView } from "../hooks/useStudio";
import { OpenPins } from "../model/OpenPins";
import type { Sheet } from "../model/Sheet";
import { States } from "../model/State";
import { PartPins } from "./PartPins";

/** The marks of the open pins of a drawing, those with a problem stressed. */
export const OpenPinMarks = memo(function OpenPinMarks(props: { sheet: Sheet }) {
  const issues = useView((state) => States.active(state)?.issues);
  const inTheWay = useView((state) => States.active(state)?.inTheWay);
  const { sheet } = props;
  const states = OpenPins.states(sheet, [...(inTheWay ?? []), ...(issues ?? [])]);
  return (
    <>
      {sheet.design.components.map((each) => (
        <PartPins key={each.name} catalog={sheet.catalog} component={each} state={states.get(each.id) ?? ""} />
      ))}
    </>
  );
});
