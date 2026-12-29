import type { Held } from "../model/TableEntry";
import type { Reading } from "../model/TableFiles";

/** What a table has not taken: why it was refused, or the ways it may be read, side by side, and the way to let it go. */
export function HeldEntries(props: {
  held: readonly (readonly [string, Held])[];
  choose: (entry: Held, reading: Reading) => void;
  forget: (entry: Held) => void;
}) {
  return props.held.map(([key, entry]) => (
    <div key={key} className="held-entry">
      <em>{`${entry.where}: ${entry.said ?? "may be read in more than one way"}`}</em>
      {entry.readings.map((reading) => (
        <button
          key={reading.id}
          type="button"
          title={reading.read}
          onClick={() => {
            props.choose(entry, reading);
          }}
        >
          {reading.said}
        </button>
      ))}
      <button
        type="button"
        aria-label={`Forget ${entry.where}`}
        title="Keep the table as it is"
        onClick={() => {
          props.forget(entry);
        }}
      >
        Forget
      </button>
    </div>
  ));
}
