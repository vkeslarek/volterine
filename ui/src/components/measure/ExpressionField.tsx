import { useEffect, useRef, useState } from "react";

import { useStudio } from "../../hooks/useStudio";
import { Computed, type Fault, type FunctionEntry } from "../../model/Computed";
import type { Target } from "../../model/Computing";
import { Said } from "../Said";

/**
 * A field for an expression or a measurement, with a list of functions that writes one in. Enter or the button asks the
 * core; what is wrong stays in the field, marked where it is wrong, with the reason.
 */
export function ExpressionField(props: {
  label: string;
  wanted: "curve" | "number";
  functions: readonly FunctionEntry[];
  target: Target | undefined;
  initial?: string;
  accept: (text: string) => void;
  /** Closes the field, which was opened by the person to be typed in: Esc does it. */
  close: () => void;
}) {
  const studio = useStudio();
  const [text, setText] = useState(props.initial ?? "");
  const [fault, setFault] = useState<Fault | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
  }, []);
  const offered = props.functions.filter((each) => each.measure === (props.wanted === "number"));
  const submit = () => {
    const { target } = props;
    if (target === undefined || text.trim() === "") {
      return;
    }
    void studio.projects.attempt(async () => {
      const asked = props.wanted === "curve" ? "curve" : "measure";
      const answer = await studio.computing[asked](target, text);
      if (answer.kind === "fault") {
        setFault(answer.fault);
      } else {
        setFault(undefined);
        setText("");
        // The keys go back to the plot, so that the next shortcut is not typed here.
        input.current?.blur();
        props.accept(text);
      }
    });
  };
  const marked = fault === undefined ? undefined : Computed.marked(text, fault);
  return (
    <form
      className="expression"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          props.close();
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <input
        ref={input}
        aria-label={props.label}
        className={fault === undefined ? "" : "bad"}
        spellCheck={false}
        placeholder={props.wanted === "curve" ? "v(out) - v(in)" : "rms(v(out))"}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setFault(undefined);
        }}
      />
      <select
        aria-label={`Insert a function into ${props.label}`}
        value=""
        onChange={(event) => {
          setText(`${event.target.value}(${text})`);
          setFault(undefined);
        }}
      >
        <option value="">fx</option>
        {offered.map((each) => (
          <option key={each.name} value={each.name}>
            {each.title}
          </option>
        ))}
      </select>
      <button type="submit">Add</button>
      {marked === undefined || fault === undefined ? null : (
        <div className="expression-fault" role="alert">
          <code>
            {marked.before}
            <mark>{marked.at}</mark>
            {marked.after}
          </code>
          <em>
            <Said words={fault.message} />
          </em>
        </div>
      )}
    </form>
  );
}
