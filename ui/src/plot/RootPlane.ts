/** The plane of poles and zeros: how far its axes reach and where a root stands in a square picture. */

/** A pole or a zero, in radians per second. */
export interface Root {
  readonly kind: "pole" | "zero";
  readonly re: number;
  readonly im: number;
}

/** The plane that shows some roots, the same scale both ways and nought in the middle. */
export class RootPlane {
  /** How far each axis reaches either way. */
  public readonly reach: number;

  /** The plane of `roots`. */
  public constructor(roots: readonly Root[]) {
    const furthest = Math.max(0, ...roots.flatMap((root) => [Math.abs(root.re), Math.abs(root.im)]));
    this.reach = furthest === 0 ? 1 : RootPlane.round(furthest * 1.15);
  }

  /** The least of 1, 2 or 5 times a power of ten that is at least `value`. */
  private static round(value: number): number {
    const power = 10 ** Math.floor(Math.log10(value));
    const step = [1, 2, 5, 10].find((each) => each * power >= value) ?? 10;
    return step * power;
  }

  /** A root's place in a square of `size`, the imaginary axis up. */
  public place(root: { readonly re: number; readonly im: number }, size: number): readonly [number, number] {
    const half = size / 2;
    return [half + (root.re / this.reach) * half, half - (root.im / this.reach) * half];
  }
}
