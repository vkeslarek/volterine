import type { Reading } from "../model/Answers";
import { Quantity } from "../model/Quantity";

/** The values of an operating point. */
export function Readings(props: { readings: readonly Reading[] }) {
  return (
    <table className="readings">
      <thead>
        <tr>
          <th>signal</th>
          <th>value</th>
        </tr>
      </thead>
      <tbody>
        {props.readings.map((reading) => (
          <tr key={reading.name}>
            <td>{reading.name}</td>
            <td>{reading.value === undefined ? "—" : Quantity.written(reading.value, reading.unit)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
