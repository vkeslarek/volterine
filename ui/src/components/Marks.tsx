import { memo } from "react";

import type { Label, Probe } from "../model/Design";
import type { Point } from "../model/Geometry";
import { Keys, type Selection } from "../model/Keys";
import { NetTypes } from "../model/NetTypes";
import type { Sheet } from "../model/Sheet";
import { NetLabel } from "./NetLabel";
import { ProbeGlyph } from "./ProbeGlyph";

/** The net labels and the probes. */
export const Marks = memo(function Marks(props: { sheet: Sheet; selection: Selection }) {
  const { sheet, selection } = props;
  const chosen = (key: string) => (selection.has(key) ? "selected" : "");
  const types = NetTypes.of(sheet);
  return (
    <>
      {sheet.design.labels.map((label: Label) => (
        <NetLabel
          key={Keys.label(label)}
          catalog={sheet.catalog}
          label={label}
          state={chosen(Keys.label(label))}
          token={types.at(label.at)?.label}
        />
      ))}
      {sheet.design.probes.map((probe: Probe) => {
        const at: Point | undefined = sheet.probeAt(probe);
        return at === undefined ? null : (
          <ProbeGlyph
            key={probe.name}
            at={at}
            measures={probe.measures}
            name={probe.name}
            caption={sheet.probeCaption(probe)}
            reads={types.at(at)?.probe}
            state={chosen(Keys.probe(probe))}
          />
        );
      })}
    </>
  );
});
