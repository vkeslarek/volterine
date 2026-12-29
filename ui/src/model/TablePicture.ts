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

/** The drawings, in a box of `WIDTH` by `HEIGHT`. */
export class TablePicture {
  public static readonly WIDTH = 220;
  public static readonly HEIGHT = 140;

  /** The curve through the rows of two numbers, as the points of a line; nothing for rows that draw none. */
  public static curve(rows: readonly (readonly string[])[]): string | undefined {
    const points = rows.map((row) => [Quantity.read(row[0] ?? ""), Quantity.read(row[1] ?? "")] as const);
    const drawn = points.flatMap(([x, y]) => (x === undefined || y === undefined ? [] : [[x, y] as const]));
    if (drawn.length < 2) {
      return undefined;
    }
    const across = TablePicture.scale(
      drawn.map(([x]) => x),
      8,
      TablePicture.WIDTH - 8,
    );
    const up = TablePicture.scale(
      drawn.map(([, y]) => y),
      TablePicture.HEIGHT - 8,
      8,
    );
    return drawn.map(([x, y]) => `${across(x).toFixed(1)},${up(y).toFixed(1)}`).join(" ");
  }

  /** The place of a value between `low` and `high`, over the span of `values`. */
  private static scale(values: readonly number[], low: number, high: number): (value: number) => number {
    const least = Math.min(...values);
    const span = Math.max(...values) - least || 1;
    return (value) => low + ((value - least) / span) * (high - low);
  }

  /** The states on a circle, each with its output, and an arrow for each next state, with the level of x. */
  public static states(rows: readonly (readonly string[])[]): { nodes: Node[]; arrows: Arrow[] } {
    const place = (state: number): [number, number] => {
      const angle = (2 * Math.PI * state) / Math.max(rows.length, 1) - Math.PI;
      return [TablePicture.WIDTH / 2 + 75 * Math.cos(angle), TablePicture.HEIGHT / 2 + 34 * Math.sin(angle)];
    };
    const nodes = rows.map((row, state) => {
      const final = Number(row[0]) === state && Number(row[1]) === state;
      return { at: place(state), text: `${String(state)}/${row[2] ?? "?"}`, final };
    });
    const arrows = rows.flatMap((row, state) => {
      const next = [Number(row[0]), Number(row[1])] as const;
      const both = next[0] === next[1];
      return next.flatMap((to, level): Arrow[] => {
        if (!Number.isInteger(to) || to < 0 || to >= rows.length || (both && level === 1)) {
          return [];
        }
        return [TablePicture.arrow(place(state), place(to), both ? "0,1" : String(level))];
      });
    });
    return { nodes, arrows };
  }

  /** The arrow from one state to another, bent to one side so that two ways are told apart; a loop above its state. */
  private static arrow(from: [number, number], to: [number, number], text: string): Arrow {
    const at = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
    const [x, y] = from;
    if (x === to[0] && y === to[1]) {
      const data = `M${at(x - 6, y - 9)} C${at(x - 18, y - 30)} ${at(x + 18, y - 30)} ${at(x + 6, y - 9)}`;
      return { data, at: [x, y - 29], text };
    }
    const [dx, dy] = [to[0] - x, to[1] - y];
    const length = Math.hypot(dx, dy);
    const [bendX, bendY] = [(x + to[0]) / 2 - (dy / length) * 22, (y + to[1]) / 2 + (dx / length) * 22];
    const short = 11 / length;
    const data = `M${at(x, y)} Q${at(bendX, bendY)} ${at(to[0] - dx * short, to[1] - dy * short)}`;
    return { data, at: [bendX, bendY], text };
  }
}
