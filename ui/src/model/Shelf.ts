/** The parts a person keeps at hand: those starred, and the last placed. They belong to the person, not to a project. */

import { Json } from "./Json";

/** How many of the last placed are kept. */
const RECENT = 8;

/** What is kept, each list by the ids of parts. */
export interface Shelf {
  readonly starred: readonly string[];
  /** The last placed, the latest first. */
  readonly recent: readonly string[];
}

/** Changing and keeping a shelf. */
export class Shelves {
  /** Nothing kept. */
  public static empty(): Shelf {
    return { starred: [], recent: [] };
  }

  /** `shelf` with the part starred, or no longer. */
  public static starred(shelf: Shelf, part: string): Shelf {
    const starred = shelf.starred.includes(part) ? shelf.starred.filter((id) => id !== part) : [...shelf.starred, part];
    return { ...shelf, starred };
  }

  /** `shelf` with the part placed last. */
  public static placed(shelf: Shelf, part: string): Shelf {
    return { ...shelf, recent: [part, ...shelf.recent.filter((id) => id !== part)].slice(0, RECENT) };
  }

  /** The rows shown at the top of the palette: of the parts `shown` accepts, those rows with something in them. */
  public static rows(
    shelf: Shelf,
    shown: (part: string) => boolean = () => true,
  ): { readonly title: string; readonly ids: readonly string[] }[] {
    const rows = [
      { title: "Favourites", ids: shelf.starred },
      { title: "Last placed", ids: shelf.recent.filter((id) => !shelf.starred.includes(id)) },
    ];
    return rows.map(({ title, ids }) => ({ title, ids: ids.filter(shown) })).filter((row) => row.ids.length > 0);
  }

  /** The text kept between windows. */
  public static written(shelf: Shelf): string {
    return JSON.stringify(shelf);
  }

  /** The shelf kept in `text`; empty when nothing was kept or the text is no shelf. */
  public static read(text: string | null): Shelf {
    if (text === null) {
      return Shelves.empty();
    }
    try {
      const json = new Json(JSON.parse(text));
      return {
        starred: json.field("starred").list((each) => each.text()),
        recent: json
          .field("recent")
          .list((each) => each.text())
          .slice(0, RECENT),
      };
    } catch {
      return Shelves.empty();
    }
  }
}
