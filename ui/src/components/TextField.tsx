import { useState } from "react";

/** A field that keeps what is typed and hands it over on Enter or on leaving. */
export function TextField(props: {
  label: string;
  value: string;
  commit: (text: string) => void;
  placeholder?: string | undefined;
  hint?: string | undefined;
  fault?: string | undefined;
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
      <span>{props.label}</span>
      <input
        className={props.fault === undefined ? "" : "bad"}
        spellCheck={false}
        value={typed ?? props.value}
        placeholder={props.placeholder}
        onChange={(event) => {
          setTyped(event.target.value);
        }}
        onBlur={hand}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            hand();
          } else if (event.key === "Escape") {
            setTyped(undefined);
          }
        }}
      />
      {props.fault === undefined ? null : <em>{props.fault}</em>}
    </label>
  );
}
