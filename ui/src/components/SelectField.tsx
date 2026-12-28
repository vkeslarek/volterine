import { FieldLabel } from "./FieldLabel";

/** A field that offers choices. */
export function SelectField(props: {
  label: string;
  code?: string | undefined;
  value: string;
  choices: readonly (readonly [string, string])[];
  commit: (value: string) => void;
  hint?: string | undefined;
}) {
  return (
    <label className="field" title={props.hint}>
      <FieldLabel label={props.label} code={props.code} />
      <select
        aria-label={props.label}
        value={props.value}
        onChange={(event) => {
          props.commit(event.target.value);
          // The keys go back to the sheet: R turns the part and no letter picks another choice.
          event.target.blur();
        }}
      >
        {props.choices.map(([value, shown]) => (
          <option key={value} value={value}>
            {shown}
          </option>
        ))}
      </select>
    </label>
  );
}
