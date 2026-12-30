import { useSettingFault } from "../hooks/useSettingFault";
import { useStudio, useView } from "../hooks/useStudio";
import { ANALYSES, TEMPERATURE, type RunSettings } from "../model/Design";
import { Forms } from "../model/Forms";
import { ANALYSIS_TITLES } from "../model/RunWords";
import { BeforeRun } from "./BeforeRun";
import { BuiltinFields } from "./BuiltinFields";
import { CatalogFields } from "./CatalogFields";
import { LargestStepField } from "./LargestStepField";
import { RecordField } from "./RecordField";
import { SourcesLine } from "./SourcesLine";
import { TextField } from "./TextField";

/** The analyses with a tick each, and the values of the one in view. */
export function RunSettingsForm(props: { settings: RunSettings }) {
  const studio = useStudio();
  const { settings } = props;
  const faulted = useSettingFault(settings);
  const ticked = Forms.ticked(settings);
  const problem = useView((state) => state.step?.problem);
  const recorded = settings.analysis === "dc" || settings.analysis === "ac" || settings.analysis === "transient";
  const transient = settings.analysis === "transient";
  const holds =
    transient &&
    ((settings.transient.max_step ?? "") !== "" ||
      settings.temperature !== TEMPERATURE ||
      problem !== undefined ||
      faulted("max_step").fault !== undefined ||
      faulted("temperature").fault !== undefined);
  const temperature = (
    <div className="run-fields">
      <TextField
        label="temperature (°C)"
        {...faulted("temperature")}
        value={settings.temperature}
        commit={(value) => {
          studio.runner.settings({ temperature: value });
        }}
      />
    </div>
  );
  return (
    <div className="run-settings">
      <ul className="analyses" role="radiogroup" aria-label="Analysis">
        {ANALYSES.map((analysis) => (
          <li key={analysis}>
            <input
              type="checkbox"
              aria-label={`Run ${ANALYSIS_TITLES[analysis]}`}
              checked={ticked.includes(analysis)}
              onChange={() => {
                studio.runner.settings({ ticked: Forms.toggled(settings, analysis), analysis });
              }}
            />
            <button
              type="button"
              role="radio"
              aria-checked={settings.analysis === analysis}
              onClick={() => {
                studio.runner.settings({ analysis });
              }}
            >
              {ANALYSIS_TITLES[analysis]}
            </button>
          </li>
        ))}
      </ul>
      <div className="run-values">
        <BuiltinFields settings={settings} />
        <CatalogFields settings={settings} />
        <BeforeRun settings={settings} />
        {transient ? null : temperature}
        {settings.analysis === "op" ? <SourcesLine /> : null}
        {recorded || settings.analysis === "pss" ? (
          <RecordField settings={settings} holds={holds}>
            {transient ? (
              <>
                <LargestStepField settings={settings} />
                {temperature}
              </>
            ) : null}
          </RecordField>
        ) : null}
      </div>
    </div>
  );
}
