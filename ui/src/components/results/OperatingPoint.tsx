import { useState } from "react";

import { ReadingsOrder, type Order } from "../../model/ReadingsOrder";
import type { ResultSummary } from "../../model/ResultAnswers";

/** The values of an operating point as a table that sorts. */
export function OperatingPoint(props: { summary: ResultSummary }) {
  const [order, setOrder] = useState<Order>({ by: "name", falling: false });
  const head = (by: Order["by"], title: string) => (
    <th aria-sort={order.by === by ? (order.falling ? "descending" : "ascending") : "none"}>
      <button
        type="button"
        className="tool"
        onClick={() => {
          setOrder(ReadingsOrder.pressed(order, by));
        }}
      >
        {title}
      </button>
    </th>
  );
  return (
    <div className="op-view">
      <table className="readings">
        <thead>
          <tr>
            {head("name", "signal")}
            {head("value", "value")}
          </tr>
        </thead>
        <tbody>
          {ReadingsOrder.sorted(props.summary.readings, order).map((reading) => (
            <tr key={`${reading.signal.kind} ${reading.signal.name}`}>
              <td>{reading.signal.name}</td>
              <td>{ReadingsOrder.written(reading)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
