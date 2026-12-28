/** The choice of what a run records, as the dialog offers it. */

import { RECORDS, type RecordChoice } from "./Design";

/** Reading the choice. */
export class Recording {
  /** The choices with what the dialog calls them; the first leaves it to the number of nets. */
  public static readonly CHOICES: [string, string][] = [
    ["auto", "every net up to 32, above that the probes"],
    ["all", "every net and probe"],
    ["probes", "the probes alone"],
  ];

  /** The choice of a value of the list; nothing for the first. */
  public static read(value: string): RecordChoice | undefined {
    return RECORDS.find((each) => each === value);
  }
}
