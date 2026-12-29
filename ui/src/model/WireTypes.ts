/** The types a wire can have, as the catalog describes them. No type is named in the code. */

/** The shapes of a terminal. */
export const TERMINAL_SHAPES = ["circle", "square", "triangle", "diamond"] as const;

/** How many of the terminals of a net may drive it. */
export const DRIVERS = ["any", "one"] as const;

/** What a probe reads on a net of a type. */
export interface ProbeKind {
  readonly letter: string;
  /** The colour token of the probe. */
  readonly token: string;
  readonly unit: string;
  /** Whether a current flows into a terminal of this type. */
  readonly current: boolean;
}

/** The converters between a type and another, by the way the value goes. */
export interface Converters {
  readonly from: readonly string[];
  readonly to: readonly string[];
}

/** The parts between two widths of one type, by the way the value goes, the first offered first. */
export interface Resize {
  readonly wider: readonly string[];
  readonly narrower: readonly string[];
}

/** One type of wire. */
export interface WireType {
  readonly id: string;
  readonly title: string;
  readonly natures: readonly string[];
  readonly rank: number;
  readonly joins: readonly string[];
  readonly drivers: (typeof DRIVERS)[number];
  readonly terminal: (typeof TERMINAL_SHAPES)[number];
  /** The colour token of its wires. */
  readonly line: string;
  /** How thick its wires are drawn, in percent of the plain wire. */
  readonly linePercent: number;
  /** Whether its wires are drawn as two lines side by side. */
  readonly double?: boolean | undefined;
  /** What a wire of it holds, when it is one of a few things, as written; the place of each is the number that says it. */
  readonly states?: readonly string[] | undefined;
  /** How much thicker a wire of several bits is, in percent of its own thickness. */
  readonly widePercent?: number | undefined;
  /** Whether what a wire of it carries is a whole number of its bits, written in full. */
  readonly whole?: boolean | undefined;
  /** The least side of its terminals on the screen, in pixels; 0 leaves them to the zoom. */
  readonly terminalPixels: number;
  /** The colour token of its labels. */
  readonly label: string;
  readonly probe: ProbeKind;
  /** The part that holds an undriven net of this type at a value. */
  readonly constant: string | undefined;
  /** The parts between two widths of it. */
  readonly resize?: Resize | undefined;
  readonly converters: Readonly<Record<string, Converters>>;
}

/** Every type of wire. */
export class WireTypes {
  /** The type of ground and supply symbols. */
  public readonly marks: string;
  /** The types. */
  public readonly list: readonly WireType[];

  /** The types `list`, ground and supply symbols being of the type `marks`. */
  public constructor(marks: string, list: readonly WireType[]) {
    this.marks = marks;
    this.list = list;
  }

  /** The type with id `id`. */
  public of(id: string | undefined): WireType | undefined {
    return this.list.find((each) => each.id === id);
  }

  /** The type a port written as `nature` has. */
  public namedBy(nature: string): WireType | undefined {
    return this.list.find((each) =>
      each.natures.some((name) => {
        const [before = "", after] = name.split("{width}");
        return after === undefined ? name === nature : nature.startsWith(before) && nature.endsWith(after);
      }),
    );
  }

  /**
   * The two types of a join, the one that says which way the value goes first: a type that takes one output says it,
   * one that takes several is driven by nothing of its own.
   */
  public static leading<Side>(one: Side, other: Side, typeOf: (side: Side) => WireType | undefined): [Side, Side] {
    const says = typeOf(one)?.drivers !== "one" && typeOf(other)?.drivers === "one";
    return says ? [other, one] : [one, other];
  }

  /** The type of a net whose members have the types `members`: the highest rank among them. */
  public ofNet(members: Iterable<string>): WireType | undefined {
    let found: WireType | undefined;
    for (const id of members) {
      const type = this.of(id);
      if (type !== undefined && (found === undefined || type.rank > found.rank)) {
        found = type;
      }
    }
    return found;
  }
}
