/** What a text field does with texts longer than itself. */

/** The characters a field of the panel shows whole. */
const WIDE = 26;

/** Text fields. */
export class TextFields {
  /** Whether `text` would be cut inside a field, and so is written below it. */
  public static isLong(text: string | undefined): boolean {
    return text !== undefined && text.length > WIDE;
  }
}
