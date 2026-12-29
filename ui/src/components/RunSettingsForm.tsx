import { useStudio } from "../hooks/useStudio";
import { RecordField } from "./RecordField";
import { SourcesLine } from "./SourcesLine";
import { ANALYSES, type Analysis, type RunSettings } from "../model/Design";
import { TextField } from "./TextField";

/** The name of each analysis. */
const TITLES: Record<Analysis, string> = {
  op: "Operating point",
  dc: "DC sweep",
  ac: "AC",
  transient: "Transient",
};

/** The analysis and its values. */
export function RunSettingsForm(props: { settings: RunSettings }) {
  const studio = useStudio();
  const { settings } = props;
  const change = (changes: Partial<RunSettings>) => {
    studio.runner.settings(changes);
  };
  const { dc, ac, transient } = settings;
  return (
    <div className="run-settings">
      <div className="segmented" role="radiogroup" aria-label="Analysis">
        {ANALYSES.map((analysis) => (
          <button
            key={analysis}
            type="button"
            role="radio"
            aria-checked={settings.analysis === analysis}
            onClick={() => {
              change({ analysis });
            }}
          >
            {TITLES[analysis]}
          </button>
        ))}
      </div>
      <div className="run-fields">
        {settings.analysis === "transient" ? (
          <>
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
              placeholder="chosen by the simulator"
              hint="Set it when a fast signal is missed: a logic input counts no edge that comes and goes within one step."
              commit={(max_step) => {
                change({ transient: { ...transient, max_step } });
              }}
            />
          </>
        ) : null}
        {settings.analysis === "ac" ? (
          <>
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
          </>
        ) : null}
        {settings.analysis === "dc" ? (
          <>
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
          </>
        ) : null}
        <TextField
          label="temperature (°C)"
          value={settings.temperature}
          commit={(temperature) => {
            change({ temperature });
          }}
        />
      </div>
      {settings.analysis === "op" ? <SourcesLine /> : <RecordField settings={settings} />}
    </div>
  );
}
