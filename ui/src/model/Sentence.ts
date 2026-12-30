/** A sentence of the core, which writes what is code between backticks. */

/** A stretch of a sentence. */
export interface Stretch {
  readonly text: string;
  /** Whether it was written between backticks. */
  readonly code: boolean;
}

/** Reading sentences. */
export class Sentence {
  /** The stretches of `text`; a backtick with no other to close it stays as it is. */
  public static stretches(text: string): Stretch[] {
    const parts = text.split("`");
    if (parts.length % 2 === 0) {
      const open = parts.pop() ?? "";
      parts.push(`${parts.pop() ?? ""}\`${open}`);
    }
    return parts.map((part, place) => ({ text: part, code: place % 2 === 1 })).filter((each) => each.text !== "");
  }

  /** `text` where only text can stand. */
  public static bare(text: string): string {
    return Sentence.stretches(text)
      .map((each) => each.text)
      .join("");
  }
}
