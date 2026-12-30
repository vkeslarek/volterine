import { useEffect, useRef, useState } from "react";

import { TextFields } from "../model/TextFields";
import { FieldLabel } from "./FieldLabel";

/** A field that keeps what is typed and hands it over on Enter, which leaves it, or on leaving. */
export function TextField(props: {
  label: string;
  code?: string | undefined;
  value: string;
  /** Takes the text; a text it answers is why it is refused, which the field then says. */
  commit: (text: string) => unknown;
  placeholder?: string | undefined;
  hint?: string | undefined;
  fault?: string | undefined;
  /** Whether it is the field the form is about, drawn larger. */
  prominent?: boolean;
  /** Each new value of it hands the keys to the field, its text chosen. */
  taking?: object | undefined;
}) {
  const [typed, setTyped] = useState<string>();
  const [refused, setRefused] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const { taking } = props;
  useEffect(() => {
    if (taking !== undefined) {
      input.current?.focus();
      input.current?.select();
    }
  }, [taking]);
  const hand = () => {
    if (typed !== undefined && typed !== props.value) {
      const answer = props.commit(typed);
      setRefused(typeof answer === "string" ? answer : undefined);
    }
    setTyped(undefined);
  };
  const fault = refused ?? props.fault;
  return (
    <label className={props.prominent === true ? "field prominent" : "field"} title={props.hint}>
      <FieldLabel label={props.label} code={props.code} />
      <input
        ref={input}
        className={fault === undefined ? "" : "bad"}
        aria-label={props.label}
        spellCheck={false}
        value={typed ?? props.value}
        placeholder={TextFields.isLong(props.placeholder) ? "" : props.placeholder}
        onChange={(event) => {
          setTyped(event.target.value);
          setRefused(undefined);
        }}
        onBlur={hand}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            // The keys go back to the sheet, so that the next shortcut is not typed into the value.
            event.currentTarget.blur();
          } else if (event.key === "Escape" && typed !== undefined && typed !== props.value) {
            // The first Esc gives the field its value back; only the next one reaches the dialog.
            event.stopPropagation();
            setTyped(undefined);
          }
        }}
      />
      {TextFields.isLong(props.placeholder) && props.value === "" ? <small>Default: {props.placeholder}</small> : null}
      {fault === undefined ? null : <em>{fault}</em>}
    </label>
  );
}
