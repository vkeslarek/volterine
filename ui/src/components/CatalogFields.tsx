import { useSettingFault } from "../hooks/useSettingFault";
import { useStudio } from "../hooks/useStudio";
import type { RunSettings } from "../model/Design";
import { Forms, type AnalysisForm, type FormField } from "../model/Forms";
import { ChoiceField } from "./ChoiceField";
import { PortList } from "./PortList";
import { Said } from "./Said";

/** What stops an analysis of the catalog or warns of it, with what mends it: before any of its fields. */
export function CatalogNotes(props: { form: AnalysisForm }) {
  const { form } = props;
  return (
    <>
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
      <PortList form={form} />
    </>
  );
}

/** `fields` of an analysis of the catalog, filled from the drawing. */
export function CatalogFields(props: { settings: RunSettings; form: AnalysisForm; fields: readonly FormField[] }) {
  const { settings, form, fields } = props;
  const studio = useStudio();
  const faulted = useSettingFault(settings);
  const commit = (field: FormField, value: string) => {
    studio.runner.settings({ fields: Forms.typed(settings, form.analysis, field.id, value) });
  };
  return fields.map((field) => (
    <ChoiceField key={`${form.analysis} ${field.id}`} field={field} commit={commit} faulted={faulted(field.id)} />
  ));
}
