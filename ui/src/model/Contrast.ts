/** How well two colours are told apart. */
export class Contrast {
  /** The ratio of WCAG between two colours written `#rrggbb`: 1 for the same, 21 for black on white. */
  public static ratio(one: string, other: string): number {
    const [low, high] = [Contrast.luminance(one), Contrast.luminance(other)].sort((left, right) => left - right);
    return ((high ?? 0) + 0.05) / ((low ?? 0) + 0.05);
  }

  private static luminance(colour: string): number {
    const [red, green, blue] = [1, 3, 5].map((place) => {
      const part = Number.parseInt(colour.slice(place, place + 2), 16) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (red ?? 0) + 0.7152 * (green ?? 0) + 0.0722 * (blue ?? 0);
  }
}
