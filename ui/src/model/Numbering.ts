/** The params that number the parts of one kind, such as the ports of a sheet. */

import type { Catalog, Part } from "./Catalog";
import type { Component, Params } from "./Design";

/** Numbering of placed parts; which param numbers which part is the catalog's data. */
export class Numbering {
  /**
   * `params` of a new `part` with its number: the lowest that no component of `others` has in that param. Params of a
   * part that is not numbered come back as they are.
   */
  public static numbered(part: Part, params: Params, others: readonly Component[], catalog: Catalog): Params {
    const { numbered } = part;
    if (numbered === undefined) {
      return params;
    }
    const taken = new Set(
      others
        .filter((other) => catalog.part(other.part)?.numbered === numbered)
        .map((other) => Number(other.params[numbered])),
    );
    let number = 1;
    while (taken.has(number)) {
      number += 1;
    }
    return { ...params, [numbered]: String(number) };
  }
}
