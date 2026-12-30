import { CircleAlert } from "lucide-react";
import { Fragment, type ReactNode } from "react";

import { Sentence } from "../model/Sentence";

/** The sentence of a fault, the names of the parts it speaks of being links that show them. */
function Words(props: { words: string; names: readonly string[]; show: (name: string) => void }) {
  return Sentence.named(props.words, props.names).map(({ text, code, name }, place) => {
    const written = code ? <code className="said">{text}</code> : text;
    return name ? (
      <button
        key={place}
        type="button"
        className="part-link"
        onClick={() => {
          props.show(text);
        }}
      >
        {written}
      </button>
    ) : (
      <Fragment key={place}>{written}</Fragment>
    );
  });
}

/**
 * One fault, in the problems list and among the faults of a run: its sign and its sentence. A fault that names no part
 * and has a place is shown by the whole row.
 */
export function FaultRow(props: {
  words: string;
  names: readonly string[];
  show: (name: string) => void;
  place?: (() => void) | undefined;
  /** What stands under the sentence: its mending, or what the simulator said. */
  children?: ReactNode;
}) {
  const { words, names, place } = props;
  return (
    <div className="fault-row">
      <CircleAlert size={14} aria-hidden="true" />
      <div>
        {names.length === 0 && place !== undefined ? (
          <button type="button" className="item fault-item" onClick={place}>
            <span>
              <Words words={words} names={names} show={props.show} />
            </span>
          </button>
        ) : (
          <p className="fault-item">
            <Words words={words} names={names} show={props.show} />
          </p>
        )}
        {props.children}
      </div>
    </div>
  );
}
