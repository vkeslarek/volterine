/** The small drawing beside a grid: the curve through the points, or the diagram of the states. */

import { Quantity } from "./Quantity";

/** An arrow of a state diagram: its path, and what is written by it. */
export interface Arrow {
  readonly data: string;
  readonly at: readonly [number, number];
  readonly text: string;
}

/** A state of a diagram. */
export interface Node {
  readonly at: readonly [number, number];
  readonly text: string;
  /** Whether it goes only to itself. */
  readonly final: boolean;
}

/** A diagram of states, in a box of `width` by `height`. */
export interface Diagram {
  readonly nodes: readonly Node[];
  readonly arrows: readonly Arrow[];
  readonly width: number;
  readonly height: number;
}

/** A point of a curve. */
type Point = readonly [number, number];

/** A rectangle of a drawing, by its middle. */
export class Box {
  public readonly middle: readonly [number, number];
  public readonly width: number;
  public readonly height: number;

  /** A box around `middle`. */
  public constructor(middle: readonly [number, number], width: number, height: number) {
    this.middle = middle;
    this.width = width;
    this.height = height;
  }

  /** Whether the two share any of their insides. */
  public meets(other: Box): boolean {
    return (
      Math.abs(this.middle[0] - other.middle[0]) * 2 < this.width + other.width &&
      Math.abs(this.middle[1] - other.middle[1]) * 2 < this.height + other.height
    );
  }
}

/** The drawings; a curve is in a box of `WIDTH` by `HEIGHT`, a diagram in no smaller one. */
export class TablePicture {
  public static readonly WIDTH = 220;
  public static readonly HEIGHT = 140;

  /** The most points a drawn curve has, however long its table. */
  private static readonly DRAWN = 800;

  /**
   * The curve of the rows of two numbers as the part computes it between them, `Linear`, `Smooth`, `Nearest` or
   * `Hold`, as the points of a line; nothing for rows that draw none.
   */
  public static curve(rows: readonly (readonly string[])[], between: string): string | undefined {
    const points = rows.map((row) => [Quantity.read(row[0] ?? ""), Quantity.read(row[1] ?? "")] as const);
    const drawn = points.flatMap(([x, y]) => (x === undefined || y === undefined ? [] : [[x, y] as const]));
    if (drawn.length < 2) {
      return undefined;
    }
    const line = TablePicture.followed(drawn, between);
    const across = TablePicture.scale(
      line.map(([x]) => x),
      8,
      TablePicture.WIDTH - 8,
    );
    const up = TablePicture.scale(
      line.map(([, y]) => y),
      TablePicture.HEIGHT - 8,
      8,
    );
    return line.map(([x, y]) => `${across(x).toFixed(1)},${up(y).toFixed(1)}`).join(" ");
  }

  /** The line that goes from point to point as `between` says. */
  private static followed(points: readonly Point[], between: string): readonly Point[] {
    if (between === "Linear") {
      return points;
    }
    const steps = Math.max(1, Math.floor(TablePicture.DRAWN / (points.length - 1)));
    const slopes = TablePicture.slopes(points);
    const pieces = points.slice(1).flatMap(([x1, y1], k): Point[] => {
      const [x0, y0] = points[k] ?? [x1, y1];
      if (between === "Hold") {
        return [
          [x1, y0],
          [x1, y1],
        ];
      }
      if (between === "Nearest") {
        const half = (x0 + x1) / 2;
        return [
          [half, y0],
          [half, y1],
          [x1, y1],
        ];
      }
      const [h, m0, m1] = [x1 - x0, slopes[k] ?? 0, slopes[k + 1] ?? 0];
      return Array.from({ length: steps }, (_, step): Point => {
        const f = (step + 1) / steps;
        const [square, cube] = [f * f, f * f * f];
        const y =
          (2 * cube - 3 * square + 1) * y0 +
          (cube - 2 * square + f) * h * m0 +
          (3 * square - 2 * cube) * y1 +
          (cube - square) * h * m1;
        return [x0 + f * h, y];
      });
    });
    return [...points.slice(0, 1), ...pieces];
  }

  /** The slope of the smooth curve at each point, as `tangent` of the library has it. */
  private static slopes(points: readonly Point[]): number[] {
    const secants = points.slice(1).map(([x1, y1], k) => {
      const [x0, y0] = points[k] ?? [x1, y1];
      return { width: x1 - x0, slope: (y1 - y0) / (x1 - x0) };
    });
    return points.map((_, k) => {
      const [before, after] = [secants[k - 1], secants[k]];
      if (before === undefined || after === undefined) {
        return (before ?? after)?.slope ?? 0;
      }
      if (before.slope * after.slope <= 0) {
        return 0;
      }
      const first = 2 * after.width + before.width;
      const second = after.width + 2 * before.width;
      return (first + second) / (first / before.slope + second / after.slope);
    });
  }

  /** The place of a value between `low` and `high`, over the span of `values`. */
  private static scale(values: readonly number[], low: number, high: number): (value: number) => number {
    const least = Math.min(...values);
    const span = Math.max(...values) - least || 1;
    return (value) => low + ((value - least) / span) * (high - low);
  }

  /**
   * The states on a ring, each with its output, and an arrow for each next state, with the level of x. The ring is as
   * wide as it takes for no two states and no two levels to lie on one another; the picture grows with it.
   */
  public static states(rows: readonly (readonly string[])[]): Diagram {
    for (let grown = 1; ; grown *= 1.2) {
      const [across, up] = [75 * grown, 34 * grown * Math.max(1, grown / 2)];
      const width = Math.max(TablePicture.WIDTH, 2 * across + 70);
      const height = Math.max(TablePicture.HEIGHT, 2 * up + 72);
      const place = (state: number): [number, number] => {
        const angle = (2 * Math.PI * state) / Math.max(rows.length, 1) - Math.PI;
        return [width / 2 + across * Math.cos(angle), height / 2 + up * Math.sin(angle)];
      };
      const nodes = rows.map((row, state) => {
        const final = Number(row[0]) === state && Number(row[1]) === state;
        return { at: place(state), text: `${String(state)}/${row[2] ?? "?"}`, final };
      });
      const taken = nodes.map((node) => new Box(node.at, 28, 28));
      const apart = taken.every((box, one) => taken.slice(one + 1).every((other) => !box.meets(other)));
      const arrows = apart ? TablePicture.arrows(rows, place, taken) : undefined;
      // Past sixteen times its size, a table this large is drawn as it falls.
      if (arrows !== undefined || grown > 16) {
        return { nodes, arrows: arrows ?? [], width, height };
      }
    }
  }

  /** An arrow for each next state, its level where nothing else is written; nothing when one finds no room. */
  private static arrows(
    rows: readonly (readonly string[])[],
    place: (state: number) => [number, number],
    taken: Box[],
  ): Arrow[] | undefined {
    const wanted = rows.flatMap((row, state) => {
      const next = [Number(row[0]), Number(row[1])] as const;
      const both = next[0] === next[1];
      return next.flatMap((to, level) =>
        !Number.isInteger(to) || to < 0 || to >= rows.length || (both && level === 1)
          ? []
          : [{ from: place(state), to: place(to), text: both ? "0,1" : String(level) }],
      );
    });
    const arrows: Arrow[] = [];
    for (const { from, to, text } of wanted) {
      const { data, along } = TablePicture.path(from, to);
      const at = [0.5, 0.35, 0.65, 0.25, 0.75]
        .map(along)
        .find((spot) => !taken.some((box) => box.meets(TablePicture.written(spot, text))));
      if (at === undefined) {
        return undefined;
      }
      taken.push(TablePicture.written(at, text));
      arrows.push({ data, at, text });
    }
    return arrows;
  }

  /** The room a level written at `at` takes: the text stands on its place, centred. */
  private static written(at: readonly [number, number], text: string): Box {
    return new Box([at[0], at[1] - 3], 5.5 * text.length + 2, 9);
  }

  /** The path from one state to another, bent to one side so that two ways are told apart, or a loop above it. */
  private static path(from: [number, number], to: [number, number]) {
    const at = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
    const [x, y] = from;
    if (x === to[0] && y === to[1]) {
      const data = `M${at(x - 6, y - 9)} C${at(x - 18, y - 30)} ${at(x + 18, y - 30)} ${at(x + 6, y - 9)}`;
      const along = (t: number): [number, number] => [x + (t - 0.5) * 24, y - 29];
      return { data, along };
    }
    const [dx, dy] = [to[0] - x, to[1] - y];
    const length = Math.hypot(dx, dy);
    const [bendX, bendY] = [(x + to[0]) / 2 - (dy / length) * 22, (y + to[1]) / 2 + (dx / length) * 22];
    const short = 11 / length;
    const data = `M${at(x, y)} Q${at(bendX, bendY)} ${at(to[0] - dx * short, to[1] - dy * short)}`;
    const along = (t: number): [number, number] => {
      const [left, right] = [(1 - t) * (1 - t), t * t];
      const middle = 2 * (1 - t) * t;
      return [left * x + middle * bendX + right * to[0], left * y + middle * bendY + right * to[1]];
    };
    return { data, along };
  }
}
