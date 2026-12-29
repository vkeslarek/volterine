import { useState } from "react";

import { useView } from "../../hooks/useStudio";
import { useSubjects } from "../../hooks/useSubjects";
import { ReadingsOrder, type Order } from "../../model/ReadingsOrder";
import type { ResultSummary } from "../../model/ResultAnswers";
import { States } from "../../model/State";
import { SourcesLine } from "../SourcesLine";

/** The values of an operating point as a table that sorts. */
export function OperatingPoint(props: { summary: ResultSummary }) {
  const [order, setOrder] = useState<Order>({ by: "name", falling: false });
  const subjects = useSubjects();
  const design = useView((state) => States.active(state)?.design);
  const readings = design === undefined ? [] : ReadingsOrder.named(props.summary.readings, design, subjects);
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
      <SourcesLine />
      <table className="readings">
        <thead>
          <tr>
            {head("name", "signal")}
            {head("value", "value")}
          </tr>
        </thead>
        <tbody>
          {ReadingsOrder.sorted(readings, order).map((reading, place) => (
            <tr key={`${String(place)} ${reading.signal.name}`}>
              <td>{reading.signal.name}</td>
              <td>{ReadingsOrder.written(reading, subjects.wire(reading.signal))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
