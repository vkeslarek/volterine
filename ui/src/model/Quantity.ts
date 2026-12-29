/** Numbers as a person types them: digits with an optional exponent or a suffix of MSL. */

/** What a suffix multiplies by. */
const SUFFIXES: Readonly<Record<string, number>> = {
  T: 1e12,
  G: 1e9,
  M: 1e6,
  k: 1e3,
  m: 1e-3,
  u: 1e-6,
  µ: 1e-6,
  μ: 1e-6,
  n: 1e-9,
  p: 1e-12,
  f: 1e-15,
  a: 1e-18,
};

/** The prefixes a result is written with. */
const PREFIXES: readonly (readonly [number, string])[] = [
  [1e9, "G"],
  [1e6, "M"],
  [1e3, "k"],
  [1, ""],
  [1e-3, "m"],
  [1e-6, "µ"],
  [1e-9, "n"],
  [1e-12, "p"],
  [1e-15, "f"],
];

/** Reading and writing of quantities. */
export class Quantity {
  /** The number `text` names; nothing when it is not a number with an optional suffix. */
  public static read(text: string): number | undefined {
    const trimmed = text.trim();
    const match = /^(-?\d+(?:\.\d+)?)(?:([eE][+-]?\d+)|([TGMkmuµμnpfa]))?$/.exec(trimmed);
    if (match === null) {
      return undefined;
    }
    const [, number = "", exponent = "", suffix] = match;
    const value = Number(`${number}${exponent}`) * (suffix === undefined ? 1 : (SUFFIXES[suffix] ?? 1));
    return Number.isFinite(value) ? value : undefined;
  }

  /**
   * `value` with a prefix and its `unit`, to four significant digits, or `digits`. A temperature in degrees Celsius
   * counts from its own zero: it takes no prefix, and five digits at least, so that a change of millikelvins shows.
   */
  public static written(value: number, unit: string, digits = 4): string {
    // Less than a thousandth of the least prefix is a solver's nought.
    if (Math.abs(value) < 1e-18 || !Number.isFinite(value)) {
      return `${String(Number.isFinite(value) ? 0 : value)} ${unit}`.trim();
    }
    if (unit.startsWith("°C")) {
      return `${String(Number(value.toPrecision(Math.max(digits, 5))))} ${unit}`;
    }
    const [size, prefix] = PREFIXES.find(([size]) => Math.abs(value) >= size * (1 - 0.5 / 10 ** digits)) ?? [
      1e-15,
      "f",
    ];
    const number = Number((value / size).toPrecision(digits));
    return `${String(number)} ${prefix}${unit}`.trim();
  }
}
