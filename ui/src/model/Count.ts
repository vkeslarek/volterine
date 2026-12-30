/** How a number of things is said. */
export class Count {
  /** `count` of the thing `one`, whose plural takes an `s`: "1 row", "2 rows". */
  public static of(count: number, one: string): string {
    return `${count.toLocaleString("en-US")} ${one}${count === 1 ? "" : "s"}`;
  }
}
