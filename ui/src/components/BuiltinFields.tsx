import { useStudio, useView } from "../hooks/useStudio";
import type { RunSettings } from "../model/Design";
import { FastFields } from "./FastFields";
import { TextField } from "./TextField";

/** The values of the sweeps and the transient, which have settings of their own in the design. */
export function BuiltinFields(props: { settings: RunSettings }) {
  const studio = useStudio();
  const step = useView((state) => state.step);
  const { settings } = props;
  const change = (changes: Partial<RunSettings>) => {
    studio.runner.settings(changes);
  };
  const { dc, ac, transient } = settings;
  if (settings.analysis === "transient") {
    return (
      <div className="run-fields">
        <TextField
          label="stop time (s)"
          value={transient.stop}
          commit={(stop) => {
            change({ transient: { ...transient, stop } });
          }}
        />
        <TextField
          label="largest step (s)"
          value={transient.max_step ?? ""}
          placeholder={step?.shown}
          hint="Left empty, it follows the sources and delay lines of the sheet."
          fault={(transient.max_step ?? "") === "" ? step?.problem : undefined}
          commit={(max_step) => {
            change({ transient: { ...transient, max_step } });
          }}
        />
        {(transient.max_step ?? "") === "" && step !== undefined && step.hint !== "" ? (
          <p className="hint">{step.hint}</p>
        ) : null}
        <FastFields settings={settings} />
      </div>
    );
  }
  if (settings.analysis === "ac") {
    return (
      <div className="run-fields">
        <TextField
          label="from (Hz)"
          value={ac.from}
          commit={(from) => {
            change({ ac: { ...ac, from } });
          }}
        />
        <TextField
          label="to (Hz)"
          value={ac.to}
          commit={(to) => {
            change({ ac: { ...ac, to } });
          }}
        />
        <TextField
          label="points / decade"
          value={ac.per_decade}
          commit={(per_decade) => {
            change({ ac: { ...ac, per_decade } });
          }}
        />
      </div>
    );
  }
  if (settings.analysis !== "dc") {
    return null;
  }
  return (
    <div className="run-fields">
      <TextField
        label="sweep"
        value={dc.sweep}
        placeholder="first source, e.g. V1.dc"
        commit={(sweep) => {
          change({ dc: { ...dc, sweep } });
        }}
      />
      <TextField
        label="from"
        value={dc.from}
        commit={(from) => {
          change({ dc: { ...dc, from } });
        }}
      />
      <TextField
        label="to"
        value={dc.to}
        commit={(to) => {
          change({ dc: { ...dc, to } });
        }}
      />
      <TextField
        label="step"
        value={dc.step}
        commit={(step) => {
          change({ dc: { ...dc, step } });
        }}
      />
    </div>
  );
}
