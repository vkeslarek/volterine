/** Where the sheet is looked at: the zoom and the shift of the grid on the screen. */

import { Geometry, type Box, type Point } from "./Geometry";

/** Pixels of one grid step at zoom 1. */
export const STEP = 10;

/** The least and the greatest zoom. */
export const ZOOMS = [0.2, 5] as const;

/** The view of a sheet: a screen point is `world * STEP * zoom + (x, y)`. */
export class Viewport {
  /** Magnification. */
  public readonly zoom: number;
  /** Screen x of the grid's origin. */
  public readonly x: number;
  /** Screen y of the grid's origin. */
  public readonly y: number;

  /** A view; the zoom is kept in bounds. */
  public constructor(zoom = 1.6, x = 240, y = 200) {
    this.zoom = Math.min(ZOOMS[1], Math.max(ZOOMS[0], zoom));
    this.x = x;
    this.y = y;
  }

  /** Pixels of one grid step. */
  public scale(): number {
    return STEP * this.zoom;
  }

  /** `pixels` of the screen in grid steps, kept between `least` and `most` steps. */
  public reach(pixels: number, least: number, most: number): number {
    return Math.max(least, Math.min(most, pixels / this.scale()));
  }

  /** The point of the plane, in grid steps, under a screen point. */
  public world(screen: Point): Point {
    return [(screen[0] - this.x) / this.scale(), (screen[1] - this.y) / this.scale()];
  }

  /** The grid point nearest a screen point. */
  public grid(screen: Point): Point {
    const [x, y] = this.world(screen);
    return Geometry.snap(x, y);
  }

  /** The screen point of a point of the plane. */
  public screen(world: Point): Point {
    return [world[0] * this.scale() + this.x, world[1] * this.scale() + this.y];
  }

  /** Zoomed by `factor` with the point under `screen` fixed. */
  public zoomedAt(screen: Point, factor: number): Viewport {
    const world = this.world(screen);
    const zoomed = new Viewport(this.zoom * factor, 0, 0);
    return new Viewport(zoomed.zoom, screen[0] - world[0] * zoomed.scale(), screen[1] - world[1] * zoomed.scale());
  }

  /** Shifted by a screen step. */
  public panned(by: Point): Viewport {
    return new Viewport(this.zoom, this.x + by[0], this.y + by[1]);
  }

  /** The view that shows `box` in the middle of an area of `width` by `height` pixels. */
  public static fit(box: Box, width: number, height: number): Viewport {
    const [across, down] = [Math.max(box[2] - box[0], 1) + 8, Math.max(box[3] - box[1], 1) + 8];
    const zoom = new Viewport(Math.min(width / (across * STEP), height / (down * STEP), 2.5)).zoom;
    const centre = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] as const;
    return new Viewport(zoom, width / 2 - centre[0] * STEP * zoom, height / 2 - centre[1] * STEP * zoom);
  }
}
