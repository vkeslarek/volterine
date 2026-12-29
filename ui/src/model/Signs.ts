/** The signs of the inputs of a sum, written `+-`: one input to a character. */

/** Edits of such a text. */
export class Signs {
  /** `signs` with the one at `place` turned over. */
  public static turned(signs: string, place: number): string {
    const turned = signs[place] === "+" ? "-" : "+";
    return `${signs.slice(0, place)}${turned}${signs.slice(place + 1)}`;
  }

  /** `signs` with one more input, added. */
  public static longer(signs: string): string {
    return `${signs}+`;
  }

  /** `signs` without the last input. */
  public static shorter(signs: string): string {
    return signs.slice(0, -1);
  }

  /** What each input is, with a name of its own for the list. */
  public static inputs(signs: string): { place: number; mark: string; named: string }[] {
    return Array.from({ length: signs.length }, (_, place) => signs.charAt(place)).map((sign, place) => ({
      place,
      mark: sign === "-" ? "\u2212" : "+",
      named: `Input ${String(place + 1)} ${sign === "-" ? "is taken away" : "is added"}`,
    }));
  }
}
