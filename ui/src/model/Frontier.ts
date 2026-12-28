/** A queue that gives the entry of least cost first: the open end of a search. */

/** Entries ordered by cost. */
export class Frontier<Entry> {
  /** A binary heap of costs and entries. */
  private readonly heap: [number, Entry][] = [];

  /** Adds an entry. */
  public add(cost: number, entry: Entry): void {
    this.heap.push([cost, entry]);
    let place = this.heap.length - 1;
    while (place > 0) {
      const above = (place - 1) >> 1;
      if (this.cost(above) <= cost) {
        break;
      }
      this.swap(place, above);
      place = above;
    }
  }

  /** Takes the cheapest entry; nothing when there is none. */
  public take(): Entry | undefined {
    const first = this.heap[0];
    const last = this.heap.pop();
    if (first === undefined || last === undefined) {
      return undefined;
    }
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.sink();
    }
    return first[1];
  }

  /** Moves the first entry down to its place. */
  private sink(): void {
    let place = 0;
    for (;;) {
      const left = 2 * place + 1;
      const least = this.cost(left + 1) < this.cost(left) ? left + 1 : left;
      if (this.cost(least) >= this.cost(place)) {
        return;
      }
      this.swap(place, least);
      place = least;
    }
  }

  /** The cost at a place; infinite past the end. */
  private cost(place: number): number {
    return this.heap[place]?.[0] ?? Number.POSITIVE_INFINITY;
  }

  /** Exchanges two places. */
  private swap(one: number, other: number): void {
    const [left, right] = [this.heap[one], this.heap[other]];
    if (left !== undefined && right !== undefined) {
      this.heap[one] = right;
      this.heap[other] = left;
    }
  }
}
