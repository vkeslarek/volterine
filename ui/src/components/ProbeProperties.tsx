import { Trash2 } from "lucide-react";

import { useStudio } from "../hooks/useStudio";
import type { Probe } from "../model/Design";
import { Fields } from "../model/Fields";
import { SelectField } from "./SelectField";
import { TextField } from "./TextField";

/** The name of a probe and what it reads. */
export function ProbeProperties(props: { probe: Probe }) {
  const studio = useStudio();
  const { probe } = props;
  return (
    <>
      <p className="kind">Probe</p>
      <TextField
        label="name"
        value={probe.name}
        commit={(name) => {
          studio.editing.fields((sheet) => Fields.renamedProbe(sheet, probe, name));
        }}
      />
      <SelectField
        label="reads"
        value={probe.measures}
        choices={[
          ["voltage", "voltage of the net"],
          ["current", "current into a terminal"],
        ]}
        commit={() => {
          studio.editing.fields((sheet) => Fields.remeasured(sheet, probe));
        }}
      />
      {probe.terminal === undefined ? null : <p className="hint mono">{probe.terminal}</p>}
      <div className="row">
        <button
          type="button"
          onClick={() => {
            studio.editing.remove();
          }}
        >
          <Trash2 size={14} /> Delete
        </button>
      </div>
    </>
  );
}
