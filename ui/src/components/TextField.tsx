import { useState } from "react";

import { TextFields } from "../model/TextFields";
import { FieldLabel } from "./FieldLabel";

/** A field that keeps what is typed and hands it over on Enter, which leaves it, or on leaving. */
export function TextField(props: {
  label: string;
  code?: string | undefined;
  value: string;
  commit: (text: string) => void;
  placeholder?: string | undefined;
  hint?: string | undefined;
  fault?: string | undefined;
  /** Whether it takes the keys as it appears, its text chosen. */
  taking?: boolean | undefined;
}) {
  const [typed, setTyped] = useState<string>();
  const hand = () => {
    if (typed !== undefined && typed !== props.value) {
      props.commit(typed);
    }
    setTyped(undefined);
  };
  return (
    <label className="field" title={props.hint}>
      <FieldLabel label={props.label} code={props.code} />
      <input
        className={props.fault === undefined ? "" : "bad"}
        aria-label={props.label}
        spellCheck={false}
        autoFocus={props.taking}
        onFocus={(event) => {
          if (props.taking === true) {
            event.target.select();
          }
        }}
        value={typed ?? props.value}
        placeholder={TextFields.isLong(props.placeholder) ? "" : props.placeholder}
        onChange={(event) => {
          setTyped(event.target.value);
        }}
        onBlur={hand}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            // The keys go back to the sheet, so that the next shortcut is not typed into the value.
            event.currentTarget.blur();
          } else if (event.key === "Escape") {
            setTyped(undefined);
          }
        }}
      />
      {TextFields.isLong(props.placeholder) && props.value === "" ? <small>Default: {props.placeholder}</small> : null}
      {props.fault === undefined ? null : <em>{props.fault}</em>}
    </label>
  );
}
