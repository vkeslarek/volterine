/**
 * What a plot is drawn from, and the one door to drawing it: a renderer takes a picture and puts it on the screen. The
 * rest of the application knows no more of drawing than this, so that the way it is drawn can be changed.
 */

import type { AxisScale, Tick } from "./AxisScale";
import type { Trace } from "./Trace";
import type { Track } from "./Track";

/** A rectangle in pixels of the plot. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** The axis a curve is read on. */
export type Side = "left" | "right";

/** One curve of a pane. */
export interface CurvePicture {
  readonly trace: Trace;
  readonly side: Side;
  /** A CSS colour as the browser computes it, such as `rgb(1, 2, 3)`. */
  readonly colour: string;
  /** Whether its points are drawn as marks, so that a straight piece between two is seen for what it is. */
  readonly marked?: boolean | undefined;
}

/** One vertical axis of a pane. */
export interface SidePicture {
  readonly scale: AxisScale;
  readonly ticks: readonly Tick[];
  /** The unit of its values, by which a plot keeps its range. */
  readonly unit: string;
  /** What is written over it. */
  readonly title: string;
}

/** One pane: a frame with its axes and curves. */
export interface PanePicture {
  /** The frame inside its axes. */
  readonly box: Box;
  readonly x: AxisScale;
  readonly ticks: readonly Tick[];
  /** Whether the ticks of x are written under this pane. */
  readonly labelled: boolean;
  readonly left: SidePicture;
  readonly right: SidePicture | undefined;
  readonly curves: readonly CurvePicture[];
  /** Of the pane of a digital signal: what it is. */
  readonly track?: Track;
}

/** The colours and font of the axes. */
export interface Ink {
  readonly text: string;
  readonly line: string;
  readonly font: string;
}

/** A whole plot. */
export interface Picture {
  /** The size in CSS pixels. */
  readonly width: number;
  readonly height: number;
  /** Pixels of the screen to a CSS pixel. */
  readonly ratio: number;
  readonly panes: readonly PanePicture[];
  readonly ink: Ink;
  /** What is written in the corner of each pane, such as that the run was fast. */
  readonly mark?: string | undefined;
}

/** Where the mark of a picture is written. */
export class Corners {
  /**
   * The right end and the top of the mark in each pane of curves, inside its frame; of a picture of logic tracks alone,
   * over the first of them.
   */
  public static of({ mark, panes }: Picture): readonly (readonly [number, number])[] {
    if (mark === undefined) {
      return [];
    }
    const curved = panes.filter((pane) => pane.track === undefined);
    return curved.length > 0
      ? curved.map(({ box }) => [box.left + box.width - 4, box.top + 3])
      : panes.slice(0, 1).map(({ box }) => [box.left + box.width - 4, box.top - 14]);
  }
}

/** Puts pictures on the screen. */
export interface Renderer {
  /** Draws `picture`, replacing what was drawn. */
  draw(picture: Picture): void;
}
