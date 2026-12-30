import { useState } from "react";

import { useSettingFault } from "../hooks/useSettingFault";
import { useStudio } from "../hooks/useStudio";
import type { RunSettings } from "../model/Design";
import { FastFields } from "./FastFields";
import { TextField } from "./TextField";

/** The values of the sweeps and the transient, which have settings of their own in the design. */
export function BuiltinFields(props: { settings: RunSettings }) {
  const studio = useStudio();
  // The keys go to the stop time when the dialog opens on a transient.
  const [opened] = useState(() => ({}));
  const { settings } = props;
  const change = (changes: Partial<RunSettings>) => {
    studio.runner.settings(changes);
  };
  const { dc, ac, transient } = settings;
  const faulted = useSettingFault(settings);
  if (settings.analysis === "transient") {
    return (
      <div className="run-fields">
        <TextField
          label="simulate for: stop time (s)"
          value={transient.stop}
          prominent
          fault={faulted("stop").fault}
          taking={faulted("stop").taking ?? opened}
          commit={(stop) => {
            change({ transient: { ...transient, stop } });
          }}
        />
        <FastFields settings={settings} />
      </div>
    );
  }
  if (settings.analysis === "ac") {
    return (
      <div className="run-fields">
        <TextField
          label="from (Hz)"
          {...faulted("from")}
          value={ac.from}
          commit={(from) => {
            change({ ac: { ...ac, from } });
          }}
        />
        <TextField
          label="to (Hz)"
          {...faulted("to")}
          value={ac.to}
          commit={(to) => {
            change({ ac: { ...ac, to } });
          }}
        />
        <TextField
          label="points / decade"
          {...faulted("per_decade")}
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
        {...faulted("from")}
        value={dc.from}
        commit={(from) => {
          change({ dc: { ...dc, from } });
        }}
      />
      <TextField
        label="to"
        {...faulted("to")}
        value={dc.to}
        commit={(to) => {
          change({ dc: { ...dc, to } });
        }}
      />
      <TextField
        label="step"
        {...faulted("step")}
        value={dc.step}
        commit={(step) => {
          change({ dc: { ...dc, step } });
        }}
      />
    </div>
  );
}
