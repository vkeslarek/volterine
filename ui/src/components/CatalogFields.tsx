import { useState } from "react";

import { useSettingFault } from "../hooks/useSettingFault";
import { useStudio, useView } from "../hooks/useStudio";
import type { RunSettings } from "../model/Design";
import { Forms, type AnalysisForm, type FormField } from "../model/Forms";
import { ChoiceField } from "./ChoiceField";
import { PortList } from "./PortList";
import { DisclosureSummary } from "./Disclosure";
import { Said } from "./Said";

/** The fields of an analysis of the catalog, filled from the drawing, with what stops it. */
export function CatalogFields(props: { settings: RunSettings }) {
  const { settings } = props;
  const studio = useStudio();
  const form = useView((state) => state.forms.find((each) => each.analysis === settings.analysis));
  const [opened, setOpened] = useState(false);
  const faulted = useSettingFault(settings);
  if (form === undefined) {
    return null;
  }
  const commit = (field: FormField, value: string) => {
    studio.runner.settings({ fields: Forms.typed(settings, form.analysis, field.id, value) });
  };
  const usual = form.fields.filter((field) => !field.more);
  const more = form.fields.filter((field) => field.more);
  const drawn = (of: AnalysisForm, fields: readonly FormField[]) => (
    <div className="run-fields">
      {fields.map((field) => (
        <ChoiceField key={`${of.analysis} ${field.id}`} field={field} commit={commit} faulted={faulted(field.id)} />
      ))}
    </div>
  );
  return (
    <>
      <p className="hint">{form.about}</p>
      {drawn(form, usual)}
      <PortList form={form} />
      {more.length === 0 ? null : (
        <details
          className="more"
          open={opened || Forms.hidden(form) || more.some((field) => faulted(field.id).fault !== undefined)}
          onToggle={(event) => {
            setOpened(event.currentTarget.open);
          }}
        >
          {/* Not closed over a fault: nothing else on the dialog would show it. */}
          <DisclosureSummary
            onClick={(event) => {
              if (Forms.hidden(form)) {
                event.preventDefault();
              }
            }}
          >
            More
          </DisclosureSummary>
          {drawn(form, more)}
        </details>
      )}
      {Forms.under(form).map((problem) => (
        <p key={problem.message} className="note fault-item">
          <Said words={problem.message} />
        </p>
      ))}
      {form.warnings.map((warning) => (
        <p key={warning} className="note">
          <Said words={warning} />
        </p>
      ))}
    </>
  );
}
