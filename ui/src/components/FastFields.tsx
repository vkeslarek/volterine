import { useSettingFault } from "../hooks/useSettingFault";
import { useStudio, useView } from "../hooks/useStudio";
import type { RunSettings } from "../model/Design";
import { Fast } from "../model/Fast";
import { FastSwitch } from "./FastSwitch";
import { FieldLabel } from "./FieldLabel";
import { TextField } from "./TextField";
import { Said } from "./Said";

/** The choice of a fast transient and, when it is fast, its smallest detail with what that costs. */
export function FastFields(props: { settings: RunSettings }) {
  const studio = useStudio();
  const fast = useView((state) => state.fast);
  const { settings } = props;
  const faulted = useSettingFault(settings)("fast_step");
  return (
    <>
      <div className="field">
        <FieldLabel label="Accuracy" />
        <FastSwitch settings={settings} />
      </div>
      {Fast.chosen(settings) ? (
        <>
          <TextField
            label="Smallest detail (s)"
            value={settings.transient.fast_step ?? ""}
            placeholder={fast?.shown}
            hint="Nothing shorter is drawn."
            fault={faulted.fault ?? fast?.problem}
            taking={faulted.taking}
            commit={(fast_step) => {
              studio.runner.settings({ transient: { ...settings.transient, fast_step } });
            }}
          />
          {fast === undefined ? null : (
            <p className="hint">
              {settings.transient.fast_step ? `${fast.shown}. ` : ""}
              {`At this detail ${Fast.loses(fast.step)}`}
            </p>
          )}
          {fast?.warnings.map((each) => (
            <p key={each} className="note">
              <Said words={each} />
            </p>
          ))}
        </>
      ) : null}
    </>
  );
}
