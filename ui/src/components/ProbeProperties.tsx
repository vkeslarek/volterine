import { useStudio } from "../hooks/useStudio";
import type { Probe } from "../model/Design";
import { Fields } from "../model/Fields";
import { PanelHead } from "./PanelHead";
import { SelectField } from "./SelectField";
import { TextField } from "./TextField";

/** The name of a probe and what it reads. */
export function ProbeProperties(props: { probe: Probe; grounded: boolean; taking: object | undefined }) {
  const studio = useStudio();
  const { probe } = props;
  return (
    <>
      <PanelHead kind="Probe">
        <TextField
          label="Name"
          words
          value={probe.name}
          taking={props.taking}
          commit={(name) => studio.editing.fields((sheet) => Fields.renamedProbe(sheet, probe, name))}
        />
      </PanelHead>
      <SelectField
        label="Reads"
        value={probe.measures}
        choices={[
          ["voltage", "voltage of the net"],
          ["current", "current into a terminal"],
        ]}
        commit={() => {
          studio.editing.remeasure(probe);
        }}
      />
      {props.grounded ? <p className="note">On ground: always 0 V.</p> : null}
      {probe.terminal === undefined ? null : <p className="hint mono">{probe.terminal}</p>}
    </>
  );
}
