/** The check that an edit of the wires parts no net and joins none but those it visibly put into contact. */

import { Joins } from "./Connectivity";

/** What the nets of an edit must be: those before, with the nets that were put into contact joined. */
export class Contacts {
  /** The nets that are to be one. */
  private readonly joins = new Joins();

  /** Two nets of before have been put into contact. */
  public join(one: string, other: string): void {
    this.joins.join(one, other);
  }

  /**
   * Whether places are joined after the edit exactly as before and as the contacts say. Each pair is the net of one
   * terminal, mark or piece of wire before and after.
   */
  public areAll(pairs: Iterable<readonly [string, string]>): boolean {
    const toAfter = new Map<string, string>();
    const toBefore = new Map<string, string>();
    for (const [before, after] of pairs) {
      const expected = this.joins.root(before);
      if ((toAfter.get(expected) ?? after) !== after || (toBefore.get(after) ?? expected) !== expected) {
        return false;
      }
      toAfter.set(expected, after);
      toBefore.set(after, expected);
    }
    return true;
  }
}
