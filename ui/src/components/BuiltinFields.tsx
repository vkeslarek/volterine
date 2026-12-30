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
          label="Stop time (s)"
          value={transient.stop}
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
          label="From (Hz)"
          {...faulted("from")}
          value={ac.from}
          commit={(from) => {
            change({ ac: { ...ac, from } });
          }}
        />
        <TextField
          label="To (Hz)"
          {...faulted("to")}
          value={ac.to}
          commit={(to) => {
            change({ ac: { ...ac, to } });
          }}
        />
        <TextField
          label="Points per decade"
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
        label="Sweep"
        value={dc.sweep}
        placeholder="first source, e.g. V1.dc"
        commit={(sweep) => {
          change({ dc: { ...dc, sweep } });
        }}
      />
      <TextField
        label="From"
        {...faulted("from")}
        value={dc.from}
        commit={(from) => {
          change({ dc: { ...dc, from } });
        }}
      />
      <TextField
        label="To"
        {...faulted("to")}
        value={dc.to}
        commit={(to) => {
          change({ dc: { ...dc, to } });
        }}
      />
      <TextField
        label="Step size"
        {...faulted("step")}
        value={dc.step}
        commit={(step) => {
          change({ dc: { ...dc, step } });
        }}
      />
    </div>
  );
}
