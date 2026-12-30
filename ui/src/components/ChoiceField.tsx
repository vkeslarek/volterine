import { Forms, type FormField } from "../model/Forms";
import { FieldLabel } from "./FieldLabel";
import { TextField } from "./TextField";

/** One field of a form: a list to choose from, boxes to tick, or a number to type. */
export function ChoiceField(props: {
  field: FormField;
  commit: (field: FormField, value: string) => void;
  /** What kept a run from starting for this field. */
  faulted: { fault?: string; taking?: object };
}) {
  const { field, commit, faulted } = props;
  const label = field.unit === "" ? field.title : `${field.title} (${field.unit})`;
  if (field.kind === "source" || field.kind === "output") {
    return (
      <label className="field">
        <FieldLabel label={label} />
        <select
          aria-label={label}
          value={field.value}
          onChange={(event) => {
            commit(field, event.target.value);
          }}
        >
          {field.value === "" ? <option value="">nothing to choose</option> : null}
          {field.choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.title}
            </option>
          ))}
        </select>
      </label>
    );
  }
  if (field.kind === "params") {
    const chosen = field.value.split(" ");
    return (
      <fieldset className="ticks">
        <legend>{label}</legend>
        {field.choices.map((choice) => (
          <label key={choice.value} className="check">
            <input
              type="checkbox"
              checked={chosen.includes(choice.value)}
              onChange={() => {
                commit(field, Forms.switched(field.value, choice.value));
              }}
            />
            {choice.title}
          </label>
        ))}
      </fieldset>
    );
  }
  return (
    <TextField
      label={label}
      value={field.value}
      fault={faulted.fault ?? field.fault}
      taking={faulted.taking}
      placeholder={field.optional ? "chosen by the simulator" : undefined}
      commit={(value) => {
        commit(field, value);
      }}
    />
  );
}
