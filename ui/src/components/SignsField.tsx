import { Minus, Plus } from "lucide-react";
import { useState } from "react";

import { Signs } from "../model/Signs";
import { FieldLabel } from "./FieldLabel";
import { Said } from "./Said";

/** The inputs of a sum: a button to each that turns its sign over, and one more or one fewer. */
export function SignsField(props: {
  label: string;
  value: string;
  least: number;
  most: number;
  /** Takes the signs; a text it answers is why they are refused. */
  commit: (signs: string) => unknown;
}) {
  const { value } = props;
  const [refused, setRefused] = useState<string>();
  const hand = (signs: string) => {
    const answer = props.commit(signs);
    setRefused(typeof answer === "string" ? answer : undefined);
  };
  return (
    <div className="field" role="group" aria-label={props.label}>
      <FieldLabel label={props.label} />
      <div className="signs">
        {Signs.inputs(value).map((input) => (
          <button
            key={input.place}
            type="button"
            aria-label={input.named}
            title={input.named}
            onClick={() => {
              hand(Signs.turned(value, input.place));
            }}
          >
            {input.mark}
          </button>
        ))}
        <button
          type="button"
          className="count"
          aria-label="One input fewer"
          title="One input fewer"
          disabled={value.length <= props.least}
          onClick={() => {
            hand(Signs.shorter(value));
          }}
        >
          <Minus size={14} aria-hidden="true" />
          in
        </button>
        <button
          type="button"
          className="count"
          aria-label="One input more"
          title="One input more"
          disabled={value.length >= props.most}
          onClick={() => {
            hand(Signs.longer(value));
          }}
        >
          <Plus size={14} aria-hidden="true" />
          in
        </button>
      </div>
      {refused === undefined ? null : (
        <em>
          <Said words={refused} />
        </em>
      )}
    </div>
  );
}
