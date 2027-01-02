import { memo } from "react";

import { useView } from "../hooks/useStudio";
import type { Selection } from "../model/Keys";
import { WireLevels } from "../model/WireLevels";
import { Results } from "../model/Results";
import type { Sheet } from "../model/Sheet";
import { States } from "../model/State";

/** One wire, drawn again only when its level changes. */
const LevelMark = memo(function LevelMark(props: { high: boolean; d: string }) {
  const { high, d } = props;
  return <path className={`wire-level ${high ? "high" : "low"}`} d={d} data-level={high ? "1" : "0"} />;
});

/** The digital wires in the colour of their level while a live run is in front. */
export const LevelMarks = memo(function LevelMarks(props: { sheet: Sheet; selection: Selection }) {
  const results = useView((state) => States.active(state)?.results);
  const wires = WireLevels.of(props.sheet, Results.operatingOf(results).moment, props.selection);
  return (
    <>
      {wires.map(({ key, high, d }) => (
        <LevelMark key={key} high={high} d={d} />
      ))}
    </>
  );
});
