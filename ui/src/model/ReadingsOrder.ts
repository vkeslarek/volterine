/** The values of an operating point in the order the person asks. */

import type { Design } from "./Design";
import { Names } from "./Names";
import { NetValue, type Wired } from "./NetValue";
import type { Reading } from "./ResultAnswers";
import { SignalRows } from "./SignalRows";
import type { Subjects } from "./Subjects";
import { Quantity } from "./Quantity";

/** By what an operating point is sorted, and which way. */
export interface Order {
  readonly by: "name" | "value";
  readonly falling: boolean;
}

/** Sorting and writing readings. */
export class ReadingsOrder {
  /** The readings under the names the drawing gives them now, the probes first. */
  public static named(readings: readonly Reading[], design: Design, subjects: Subjects): Reading[] {
    const signals = readings.map((reading) => reading.signal);
    return SignalRows.listed(signals, design, subjects).map(({ name, signal }) => ({
      signal: { ...signal, name },
      value: readings.find((reading) => reading.signal === signal)?.value,
      coded: readings.find((reading) => reading.signal === signal)?.coded,
    }));
  }

  /** The readings in `order`; names are compared with their numbers read, so `n2` comes before `n10`. */
  public static sorted(readings: readonly Reading[], order: Order): Reading[] {
    const sorted = [...readings].sort((left, right) =>
      order.by === "name"
        ? Names.compare(left.signal.name, right.signal.name)
        : (left.value ?? -Infinity) - (right.value ?? -Infinity),
    );
    return order.falling ? sorted.reverse() : sorted;
  }

  /** The order after a press on the head of a column: the same one turns it around. */
  public static pressed(order: Order, by: Order["by"]): Order {
    return { by, falling: order.by === by && !order.falling };
  }

  /** The value of a reading with its unit; by its type when it is read on a wire of the drawing. */
  public static written(reading: Reading, wire?: Wired): string {
    const said = reading.coded ?? reading.value;
    if (said === undefined) {
      return "—";
    }
    return wire === undefined ? Quantity.written(said, reading.signal.unit) : NetValue.written(wire, said, "panel");
  }
}
