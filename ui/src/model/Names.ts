/** Names of new elements: a letter and the lowest free number. */

/** The naming of elements. */
export class Names {
  /** Which of two names comes first: numbers in them are read, so `n2` comes before `n10`. */
  public static compare(left: string, right: string): number {
    return left.localeCompare(right, "en", { numeric: true });
  }

  /** The first of `stem1`, `stem2`, ... that is not in `taken`. */
  public static next(stem: string, taken: Iterable<string>): string {
    const used = new Set(taken);
    let number = 1;
    while (used.has(`${stem}${String(number)}`)) {
      number += 1;
    }
    return `${stem}${String(number)}`;
  }

  /** `word` after the article that goes with it: `an electrical`, `a digital`. */
  public static withArticle(word: string): string {
    return `${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}`;
  }

  /** Whether `name` may name an element: letters, digits and `_`, not first a digit. */
  public static isLegal(name: string): boolean {
    return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);
  }
}
