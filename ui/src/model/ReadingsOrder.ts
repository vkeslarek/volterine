/** The values of an operating point in the order the person asks. */

import type { Reading } from "./ResultAnswers";
import { Quantity } from "./Quantity";

/** By what an operating point is sorted, and which way. */
export interface Order {
  readonly by: "name" | "value";
  readonly falling: boolean;
}

/** Sorting and writing readings. */
export class ReadingsOrder {
  /** The readings in `order`; names are compared with their numbers read, so `n2` comes before `n10`. */
  public static sorted(readings: readonly Reading[], order: Order): Reading[] {
    const sorted = [...readings].sort((left, right) =>
      order.by === "name"
        ? left.signal.name.localeCompare(right.signal.name, "en", { numeric: true })
        : (left.value ?? -Infinity) - (right.value ?? -Infinity),
    );
    return order.falling ? sorted.reverse() : sorted;
  }

  /** The order after a press on the head of a column: the same one turns it around. */
  public static pressed(order: Order, by: Order["by"]): Order {
    return { by, falling: order.by === by && !order.falling };
  }

  /** The value of a reading with its unit. */
  public static written(reading: Reading): string {
    return reading.value === undefined ? "—" : Quantity.written(reading.value, reading.signal.unit);
  }
}
