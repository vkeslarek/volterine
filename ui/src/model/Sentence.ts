/** A sentence of the core, which writes what is code between backticks. */

/** A stretch of a sentence. */
export interface Stretch {
  readonly text: string;
  /** Whether it was written between backticks. */
  readonly code: boolean;
}

/** A stretch of a sentence, or a name in it that is a link to what it names. */
export interface Piece extends Stretch {
  readonly name: boolean;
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

  /**
   * The stretches of `text` with the first mention of each of `names` set apart, and the names it does not mention
   * after it.
   */
  public static named(text: string, names: readonly string[]): Piece[] {
    const left = new Set(names);
    const pieces = Sentence.stretches(text).flatMap(({ text: words, code }) => {
      const parts: Piece[] = [];
      let rest = words;
      for (;;) {
        const [first] = [...left]
          .map((name) => ({ name, at: Sentence.mention(rest, name) }))
          .filter((each) => each.at >= 0)
          .sort((one, other) => one.at - other.at);
        if (first === undefined) {
          return [...parts, { text: rest, code, name: false }].filter((each) => each.text !== "");
        }
        left.delete(first.name);
        parts.push({ text: rest.slice(0, first.at), code, name: false }, { text: first.name, code, name: true });
        rest = rest.slice(first.at + first.name.length);
      }
    });
    const after = [...left].flatMap((name) => [
      { text: " ", code: false, name: false },
      { text: name, code: false, name: true },
    ]);
    return [...pieces, ...after];
  }

  /** Where `name` stands in `words` as a word of its own; -1 where it does not. */
  private static mention(words: string, name: string): number {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![\\w])${escaped}(?![\\w])`).exec(words)?.index ?? -1;
  }

  /** `text` where only text can stand. */
  public static bare(text: string): string {
    return Sentence.stretches(text)
      .map((each) => each.text)
      .join("");
  }
}
