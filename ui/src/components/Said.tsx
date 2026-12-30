import { Sentence } from "../model/Sentence";

/** A sentence of the core: what it writes between backticks is set as code. */
export function Said(props: { words: string }) {
  return Sentence.stretches(props.words).map((each, place) =>
    each.code ? (
      <code key={place} className="said">
        {each.text}
      </code>
    ) : (
      each.text
    ),
  );
}
