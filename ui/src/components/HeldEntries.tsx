import type { Held } from "../model/TableEntry";
import type { Reading } from "../model/TableFiles";

/** What a table has not taken: why it was refused, or the ways it may be read, side by side. */
export function HeldEntries(props: {
  held: readonly (readonly [string, Held])[];
  choose: (key: string, entry: Held, reading: Reading) => void;
}) {
  return props.held.map(([key, entry]) => {
    const where =
      entry.cell === undefined
        ? (entry.file?.name ?? "")
        : `row ${String(entry.cell.row + 1)}, column ${String(entry.cell.column + 1)}`;
    return (
      <div key={key} className="held">
        <em>{`${where}: ${entry.said ?? "may be read in two ways"}`}</em>
        {entry.readings.map((reading) => (
          <button
            key={reading.id}
            type="button"
            onClick={() => {
              props.choose(key, entry, reading);
            }}
          >
            {reading.said}
          </button>
        ))}
      </div>
    );
  });
}
