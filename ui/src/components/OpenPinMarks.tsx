import { memo } from "react";

import { useView } from "../hooks/useStudio";
import { OpenPins } from "../model/OpenPins";
import { Problems } from "../model/Problems";
import type { Sheet } from "../model/Sheet";
import { States } from "../model/State";
import { PartPins } from "./PartPins";

/** The marks of the open pins of a drawing, those with a problem stressed. */
export const OpenPinMarks = memo(function OpenPinMarks(props: { sheet: Sheet }) {
  const issues = useView((state) => States.active(state)?.issues);
  const inTheWay = useView((state) => States.active(state)?.inTheWay);
  const { sheet } = props;
  const all = [...(inTheWay ?? []), ...(issues ?? [])];
  const states = OpenPins.states(sheet, all);
  return (
    <>
      {sheet.design.components.map((each) => (
        <PartPins key={each.name} catalog={sheet.catalog} component={each} state={states.get(each.id) ?? ""} />
      ))}
      {Problems.bare(sheet, all).map((at) => (
        <circle key={at.join()} className="problem-place" cx={at[0]} cy={at[1]} r={0.45} />
      ))}
    </>
  );
});
