import { useState } from "react";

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
  if (settings.analysis === "transient") {
    const endless = transient.endless === true;
    return (
      <div className="run-fields">
        <TextField
          label={endless ? "goes on by: stop time (s)" : "simulate for: stop time (s)"}
          value={transient.stop}
          prominent
          taking={opened}
          commit={(stop) => {
            change({ transient: { ...transient, stop } });
          }}
        />
        <label className="run-endless">
          <input
            type="checkbox"
            checked={endless}
            onChange={() => {
              change({ transient: { ...transient, endless: !endless } });
            }}
          />
          until I press Stop
        </label>
        {endless ? (
          <TextField
            label="keep the last (s)"
            value={transient.keep ?? ""}
            placeholder="ten times the stop time"
            commit={(keep) => {
              change({ transient: { ...transient, keep } });
            }}
          />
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
