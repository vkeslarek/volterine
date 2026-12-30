import { useStudio, useView } from "../hooks/useStudio";
import { Fields } from "../model/Fields";
import { Keys, type Selection } from "../model/Keys";
import { Readout } from "../model/Readout";
import type { Sheet } from "../model/Sheet";
import { ComponentProperties } from "./ComponentProperties";
import { NetProperties } from "./NetProperties";
import { PanelHead } from "./PanelHead";
import { ProbeProperties } from "./ProbeProperties";
import { TextField } from "./TextField";

/** What the panel shows of a selection. */
export function Selected(props: { sheet: Sheet; selection: Selection }) {
  const studio = useStudio();
  const { sheet, selection } = props;
  const { design } = sheet;
  const naming = useView((state) => state.naming);
  const [only] = selection.size === 1 ? selection : [];
  const taking = naming?.key === only ? naming : undefined;
  const component = design.components.find((each) => Keys.component(each) === only);
  if (component !== undefined) {
    return <ComponentProperties key={component.name} sheet={sheet} component={component} taking={taking} />;
  }
  const probe = design.probes.find((each) => Keys.probe(each) === only);
  if (probe !== undefined) {
    return <ProbeProperties key={probe.name} probe={probe} grounded={sheet.isOnGround(probe)} taking={taking} />;
  }
  const wire = only === undefined ? undefined : Keys.wireOf(only);
  if (wire !== undefined) {
    return <NetProperties key={only} sheet={sheet} wire={wire} />;
  }
  const label = design.labels.find((each) => Keys.label(each) === only);
  return (
    <>
      <PanelHead kind={Readout.kind(selection)} />
      {label === undefined ? null : (
        <>
          <TextField
            key={Keys.label(label)}
            label="Net name"
            value={label.name}
            taking={taking}
            commit={(name) => studio.editing.fields((current) => Fields.renamedLabel(current, label, name))}
          />
          <p className="hint">Points with the same label are one net.</p>
        </>
      )}
    </>
  );
}
