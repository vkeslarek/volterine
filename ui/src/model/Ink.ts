/** The colour of a type as a CSS property of an element: the token is the catalog's, the colour the theme's. */

/** Writing colour properties. */
export class Ink {
  /** The style that sets `property` to the colour of `token`; none without a token. */
  public static of(property: "--wire" | "--ink", token: string | undefined): Readonly<Record<string, string>> {
    return token === undefined ? {} : { [property]: `var(--${token})` };
  }
}
