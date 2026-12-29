/** What the program had open: the projects of the last time, and the ones opened last. They belong to the person. */

import { Json } from "./Json";

/** How many of the last projects are listed. */
const LISTED = 8;

/** What is kept between windows, each project by its folder. */
export interface Session {
  /** The last opened, the latest first. */
  readonly recent: readonly string[];
  /** Those in the tabs, in their order. */
  readonly open: readonly string[];
  /** The one in view, empty when none was. */
  readonly active: string;
}

/** Changing and keeping a session. */
export class Sessions {
  /** Nothing kept. */
  public static empty(): Session {
    return { recent: [], open: [], active: "" };
  }

  /** `recent` with `directory` opened last. */
  public static latest(recent: readonly string[], directory: string): readonly string[] {
    return [directory, ...recent.filter((each) => each !== directory)].slice(0, LISTED);
  }

  /** The text kept between windows. */
  public static written(session: Session): string {
    return JSON.stringify(session);
  }

  /** The session kept in `text`; empty when nothing was kept or the text is no session. */
  public static read(text: string | null): Session {
    try {
      const json = new Json(JSON.parse(text ?? ""));
      return {
        recent: json.field("recent").list((each) => each.text()),
        open: json.field("open").list((each) => each.text()),
        active: json.field("active").text(),
      };
    } catch {
      return Sessions.empty();
    }
  }
}
