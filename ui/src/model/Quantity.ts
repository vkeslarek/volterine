/**
 * Numbers as a person types them: digits with an optional exponent, or with a suffix of MSL as engineers write one
 * (`1k5`, `1meg`, `10 K`), and the letters of a unit after them (`4.7kΩ`). The core reads them alike.
 */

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

/** A number, then an exponent, or a suffix (with what follows the point after it) and a unit, each optional. */
const SPELLED =
  /^(-?\d+(?:\.\d+)?)(?:([eE][+-]?\d+)|(?:\s*([mM][eE][gG]|[TGMkKmuµμnpfa])(\d*))?(?:\s*([Oo]hms?|Ω|\u2126|Hz|[FHVAWs]))?)$/;

/** Words after the unit of a field that a value leaves out: `230 V` for one in `V RMS`. */
const PLAIN = / (?:RMS|per unit)$/;

/** What a value in each unit is. */
const KINDS: Readonly<Partial<Record<string, string>>> = {
  Ω: "a resistance",
  F: "a capacitance",
  H: "an inductance",
  V: "a voltage",
  A: "a current",
  W: "a power",
  Hz: "a frequency",
  s: "a time",
};

/** A value as MSL writes it. */
export interface Spelled {
  /** The digits, with a point where there is one, and the exponent. */
  readonly number: string;
  /** The suffix, or nothing. */
  readonly suffix: string;
}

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
  /** The number and suffix `text` is written with, the unit and the blanks gone; nothing when it is no value. */
  public static spelled(text: string): Spelled | undefined {
    const match = SPELLED.exec(text.trim());
    if (match === null) {
      return undefined;
    }
    const [, digits = "", exponent = "", written = "", fraction = ""] = match;
    // What follows a suffix stands for what follows the point, which a number with a point has already.
    if (fraction !== "" && digits.includes(".")) {
      return undefined;
    }
    const suffix = written.length === 3 ? "M" : written === "K" ? "k" : written;
    return { number: `${digits}${fraction === "" ? "" : `.${fraction}`}${exponent}`, suffix };
  }

  /** The number `text` names; nothing when it is no value. */
  public static read(text: string): number | undefined {
    const spelled = Quantity.spelled(text);
    if (spelled === undefined) {
      return undefined;
    }
    const value = Number(spelled.number) * (spelled.suffix === "" ? 1 : (SUFFIXES[spelled.suffix] ?? 1));
    return Number.isFinite(value) ? value : undefined;
  }

  /** The unit written after the number of `text`, `Ω` for every spelling of the ohm; empty when none is. */
  public static unit(text: string): string {
    const written = Quantity.spelled(text) === undefined ? "" : (SPELLED.exec(text.trim())?.[5] ?? "");
    return /^([Oo]hms?|\u2126)$/.test(written) ? "Ω" : written;
  }

  /**
   * Why `text` is no value of a field in `field` (`Ω`, `V or A`, `V RMS`, or empty for none): the letters of another unit
   * would be dropped and the number taken as the field's. Nothing when they are the field's, or none.
   */
  public static misfit(text: string, field: string): string | undefined {
    const written = Quantity.unit(text);
    if (written === "" || field.replace(PLAIN, "").split(" or ").includes(written)) {
      return undefined;
    }
    if (field === "") {
      return `this takes no unit, not ${written}`;
    }
    return `${KINDS[field] ?? "this"} is in ${field}, not ${written}`;
  }

  /** The number of `text` with a suffix and no unit: a cell of a list, whose columns say their units themselves. */
  public static bare(text: string): number | undefined {
    return Quantity.unit(text) === "" ? Quantity.read(text) : undefined;
  }

  /** The text meant by `text` written with a decimal comma, which no value takes: `2.2k` for `2,2k`. */
  public static meant(text: string): string | undefined {
    const pointed = text.trim().replace(",", ".");
    return pointed !== text.trim() && Quantity.read(pointed) !== undefined ? pointed : undefined;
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
