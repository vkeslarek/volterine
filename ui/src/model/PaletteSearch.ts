/** The palette's search over parts, by name, group and letter. */

import type { Catalog, Part } from "./Catalog";

/** A group of the palette with the parts shown in it. */
export interface Group {
  readonly name: string;
  readonly parts: readonly Part[];
}

/** Searching the palette. */
export class PaletteSearch {
  /** The groups with the parts that answer `search`; all of them for an empty one. */
  public static groups(catalog: Catalog, search: string): Group[] {
    const wanted = search.trim().toLowerCase();
    const answers = (part: Part): boolean =>
      wanted.length <= 1
        ? wanted === "" || part.letter.toLowerCase() === wanted
        : `${part.title} ${part.group} ${part.id} ${part.models.join(" ")}`.toLowerCase().includes(wanted);
    return catalog.data.groups
      .map((name) => ({ name, parts: catalog.data.parts.filter((part) => part.group === name && answers(part)) }))
      .filter((group) => group.parts.length > 0);
  }
}
