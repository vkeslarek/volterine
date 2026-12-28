/** The check that an edit of the wires parts no net and joins none but those it visibly put into contact. */

import { Joins } from "./Connectivity";
import type { Connectivity } from "./Connectivity";

/** What the nets of an edit must be: those before, with the nets that were put into contact joined. */
export class Contacts {
  /** The nets that are to be one. */
  private readonly joins = new Joins();

  /** Two nets of before have been put into contact. */
  public join(one: string, other: string): void {
    this.joins.join(one, other);
  }

  /** Whether the terminals of `after` are joined exactly as `before` and the contacts say. */
  public areAll(before: Connectivity, after: Connectivity): boolean {
    const toAfter = new Map<string, string>();
    const toBefore = new Map<string, string>();
    for (const [id, net] of before.terminalNets()) {
      const expected = this.joins.root(net);
      const found = after.netOfTerminal(id);
      if (found === undefined) {
        continue;
      }
      if ((toAfter.get(expected) ?? found) !== found || (toBefore.get(found) ?? expected) !== expected) {
        return false;
      }
      toAfter.set(expected, found);
      toBefore.set(found, expected);
    }
    return true;
  }
}
