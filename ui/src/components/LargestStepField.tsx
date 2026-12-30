import { useSettingFault } from "../hooks/useSettingFault";
import { useStudio, useView } from "../hooks/useStudio";
import type { RunSettings } from "../model/Design";
import { TextField } from "./TextField";

/** The largest step of a transient, which the sheet gives while none is written. */
export function LargestStepField(props: { settings: RunSettings }) {
  const studio = useStudio();
  const step = useView((state) => state.step);
  const { transient } = props.settings;
  const empty = (transient.max_step ?? "") === "";
  const faulted = useSettingFault(props.settings)("max_step");
  return (
    <>
      <TextField
        label="largest step (s)"
        value={transient.max_step ?? ""}
        placeholder={step?.shown}
        hint="Left empty, it follows the sources and delay lines of the sheet."
        fault={faulted.fault ?? step?.problem}
        taking={faulted.taking}
        commit={(max_step) => {
          studio.runner.settings({ transient: { ...transient, max_step } });
        }}
      />
      {empty && step !== undefined && step.hint !== "" ? <p className="hint">{step.hint}</p> : null}
    </>
  );
}
