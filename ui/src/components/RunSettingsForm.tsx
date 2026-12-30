import { useSettingFault } from "../hooks/useSettingFault";
import { useStudio, useView } from "../hooks/useStudio";
import { ANALYSES, TEMPERATURE, type RunSettings } from "../model/Design";
import { Forms } from "../model/Forms";
import { ANALYSIS_ABOUT, ANALYSIS_TITLES } from "../model/RunWords";
import { BeforeRun } from "./BeforeRun";
import { BuiltinFields } from "./BuiltinFields";
import { CatalogFields, CatalogNotes } from "./CatalogFields";
import { LargestStepField } from "./LargestStepField";
import { RecordField } from "./RecordField";
import { SourcesLine } from "./SourcesLine";
import { TextField } from "./TextField";

/**
 * The analyses with a tick each, and the column of the one in view, in one order for all: what it gives, what there is
 * to say before it runs, its fields, and under "More" those seldom used.
 */
export function RunSettingsForm(props: { settings: RunSettings }) {
  const studio = useStudio();
  const { settings } = props;
  const faulted = useSettingFault(settings);
  const ticked = Forms.ticked(settings);
  const problem = useView((state) => state.step?.problem);
  const form = useView((state) => state.forms.find((each) => each.analysis === settings.analysis));
  const recorded = ["dc", "ac", "transient", "pss"].includes(settings.analysis);
  const transient = settings.analysis === "transient";
  const usual = form?.fields.filter((field) => !field.more) ?? [];
  const more = form?.fields.filter((field) => field.more) ?? [];
  const holds =
    settings.temperature !== TEMPERATURE ||
    faulted("temperature").fault !== undefined ||
    more.some((field) => faulted(field.id).fault !== undefined) ||
    (transient &&
      ((settings.transient.max_step ?? "") !== "" || problem !== undefined || faulted("max_step").fault !== undefined));
  const stuck = form !== undefined && Forms.hidden(form);
  return (
    <div className="run-settings">
      <div>
        <p className="analyses-hint">Tick what runs. Click a name for its settings.</p>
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
      </div>
      <div className="run-values" key={settings.analysis}>
        <p className="hint">{ANALYSIS_ABOUT[settings.analysis] ?? form?.about}</p>
        <BeforeRun settings={settings} />
        {settings.analysis === "op" ? <SourcesLine /> : null}
        {form === undefined ? null : <CatalogNotes form={form} />}
        <BuiltinFields settings={settings} />
        {form === undefined || usual.length === 0 ? null : (
          <div className="run-fields">
            <CatalogFields settings={settings} form={form} fields={usual} />
          </div>
        )}
        <RecordField settings={settings} holds={holds || stuck} stuck={stuck} recorded={recorded}>
          {form === undefined ? null : <CatalogFields settings={settings} form={form} fields={more} />}
          {transient ? <LargestStepField settings={settings} /> : null}
          <TextField
            label="Temperature (°C)"
            {...faulted("temperature")}
            value={settings.temperature}
            commit={(value) => {
              studio.runner.settings({ temperature: value });
            }}
          />
        </RecordField>
      </div>
    </div>
  );
}
