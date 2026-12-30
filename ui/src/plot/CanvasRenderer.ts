/**
 * Draws a picture on two canvases: the frames, grid and ticks below, the curves above. Dense curves are filled pixel by
 * pixel, sparse ones stroked smooth.
 */

import type { AxisScale } from "./AxisScale";
import type { Box, PanePicture, Picture, Renderer, SidePicture } from "./Picture";
import { Polyline, type Dot } from "./Polyline";
import { Raster } from "./Raster";
import type { Samples } from "./Trace";
import { Tracks } from "./Track";

/** The width of a curve in CSS pixels. */
const LINE = 1.6;
/** The radius of a lone row. */
const DOT = 2.5;

/** The pixels of the dense curves of a pane, as the canvas takes them and as they are written. */
interface FilledPane {
  readonly image: ImageData;
  readonly raster: Raster;
}

/** The renderer of the screen. */
export class CanvasRenderer implements Renderer {
  /** The canvas of the frames. */
  private readonly frames: HTMLCanvasElement;
  /** The canvas of the curves. */
  private readonly curves: HTMLCanvasElement;
  /** The colours turned into pixels so far. */
  private readonly colours = new Map<string, number>();

  /** The pixels of the dense curves of each pane, kept from one drawing to the next while the pane keeps its size. */
  private readonly filledPanes: FilledPane[] = [];

  /** A renderer onto the two canvases, which must lie one over the other. */
  public constructor(frames: HTMLCanvasElement, curves: HTMLCanvasElement) {
    this.frames = frames;
    this.curves = curves;
  }

  /** Draws `picture`. */
  public draw(picture: Picture): void {
    const under = this.prepared(this.frames, picture);
    const over = this.prepared(this.curves, picture);
    if (under === null || over === null) {
      return;
    }
    for (const pane of picture.panes) {
      this.frame(under, picture, pane);
    }
    this.filled(over, picture);
    for (const pane of picture.panes) {
      this.stroked(over, pane);
      this.track(over, picture, pane);
      this.corner(over, picture, pane);
    }
    this.tell(picture);
  }

  /** What is written in the corner of a pane. */
  private corner(context: CanvasRenderingContext2D, { mark, ink }: Picture, { box, track }: PanePicture): void {
    if (mark === undefined || track !== undefined) {
      return;
    }
    context.font = ink.font;
    context.fillStyle = ink.text;
    context.textAlign = "right";
    context.textBaseline = "top";
    context.fillText(mark, box.left + box.width - 4, box.top + 3);
  }

  /** The name of a track and what is drawn of it beside the line of a bit. */
  private track(context: CanvasRenderingContext2D, picture: Picture, { box, x, track }: PanePicture): void {
    if (track === undefined) {
      return;
    }
    const [top, bottom, middle] = [box.top + 3, box.top + box.height - 3, box.top + box.height / 2];
    context.font = picture.ink.font;
    context.textBaseline = "middle";
    context.textAlign = "right";
    context.fillStyle = picture.ink.text;
    context.fillText(track.name, box.left - 6, middle, box.left - 8);
    context.lineWidth = 1;
    context.textAlign = "center";
    for (const band of Tracks.bands(track, box, x)) {
      context.strokeStyle = band.kind === "none" ? picture.ink.text : track.colour;
      context.fillStyle = track.colour;
      context.beginPath();
      if (band.kind === "changing") {
        context.rect(band.left, top, band.right - band.left, bottom - top);
        context.fill();
        continue;
      }
      if (band.kind === "value") {
        for (const corner of Tracks.hexagon(band, top, bottom)) {
          context.lineTo(...corner);
        }
        context.closePath();
      } else {
        for (const [x1, y1, x2, y2] of Tracks.hatching(band, top, bottom)) {
          context.moveTo(x1, y1);
          context.lineTo(x2, y2);
        }
      }
      context.stroke();
      if (band.text !== undefined) {
        context.fillStyle = picture.ink.text;
        context.fillText(band.text, (band.left + band.right) / 2, middle);
      }
    }
  }

  /** Says on the canvas how many curves it shows and over what range they were fetched: the measure of speed reads it. */
  private tell(picture: Picture): void {
    const curves = picture.panes.flatMap((pane) => pane.curves);
    const [dense] = curves.flatMap((curve) => (curve.trace.kind === "columns" ? [curve.trace.span] : []));
    const rows = curves.flatMap((curve) => (curve.trace.kind === "samples" ? [curve.trace.x] : []));
    this.curves.dataset["curves"] = String(curves.length);
    const span = dense === undefined ? [rows[0]?.[0], rows[0]?.length] : [dense.from, dense.to];
    this.curves.dataset["span"] = span.join(" ");
  }

  /** A canvas sized for `picture`, emptied, whose units are CSS pixels. */
  private prepared(canvas: HTMLCanvasElement, picture: Picture): CanvasRenderingContext2D | null {
    const width = Math.round(picture.width * picture.ratio);
    const height = Math.round(picture.height * picture.ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const context = canvas.getContext("2d");
    context?.setTransform(1, 0, 0, 1, 0, 0);
    context?.clearRect(0, 0, width, height);
    context?.setTransform(picture.ratio, 0, 0, picture.ratio, 0, 0);
    return context;
  }

  /** The grid, border, ticks and titles of one pane. */
  private frame(context: CanvasRenderingContext2D, picture: Picture, pane: PanePicture): void {
    const { box } = pane;
    const { ink } = picture;
    context.strokeStyle = ink.line;
    context.fillStyle = ink.text;
    context.font = ink.font;
    context.lineWidth = 1;
    context.beginPath();
    for (const tick of pane.ticks) {
      const across = Math.round(box.left + tick.share * box.width) + 0.5;
      context.moveTo(across, box.top);
      context.lineTo(across, box.top + box.height);
    }
    for (const tick of pane.left.ticks) {
      const down = Math.round(box.top + (1 - tick.share) * box.height) + 0.5;
      context.moveTo(box.left, down);
      context.lineTo(box.left + box.width, down);
    }
    context.rect(box.left + 0.5, box.top + 0.5, box.width, box.height);
    context.stroke();
    if (pane.labelled) {
      context.textAlign = "center";
      context.textBaseline = "top";
      for (const tick of pane.ticks) {
        context.fillText(tick.label, box.left + tick.share * box.width, box.top + box.height + 5);
      }
    }
    this.side(context, box, pane.left, "left");
    if (pane.right !== undefined) {
      this.side(context, box, pane.right, "right");
    }
  }

  /** The numbers and the title of one vertical axis. */
  private side(context: CanvasRenderingContext2D, box: Box, axis: SidePicture, side: "left" | "right"): void {
    const edge = side === "left" ? box.left - 6 : box.left + box.width + 6;
    context.textAlign = side === "left" ? "right" : "left";
    context.textBaseline = "middle";
    for (const tick of axis.ticks) {
      context.fillText(tick.label, edge, box.top + (1 - tick.share) * box.height);
    }
    context.textBaseline = "bottom";
    // Above the number of the top tick, which is centred on the frame's edge.
    context.fillText(axis.title, edge, box.top - 6);
  }

  /** The pixel of a CSS colour. */
  private pixel(colour: string): number {
    const known = this.colours.get(colour);
    if (known !== undefined) {
      return known;
    }
    const probe = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
    if (probe === null) {
      return 0xff808080;
    }
    probe.fillStyle = colour;
    probe.fillRect(0, 0, 1, 1);
    const [red = 0, green = 0, blue = 0] = probe.getImageData(0, 0, 1, 1).data;
    const pixel = ((255 << 24) | (blue << 16) | (green << 8) | red) >>> 0;
    this.colours.set(colour, pixel);
    return pixel;
  }

  /** The dense curves of every pane, filled. */
  private filled(context: CanvasRenderingContext2D, picture: Picture): void {
    const thickness = Math.max(1, Math.round(LINE * picture.ratio));
    // The pixels of panes that are gone are let go.
    this.filledPanes.splice(picture.panes.length);
    for (const [place, pane] of picture.panes.entries()) {
      const width = Math.round(pane.box.width * picture.ratio);
      const height = Math.round(pane.box.height * picture.ratio);
      const dense = pane.curves.filter((curve) => curve.trace.kind === "columns");
      if (dense.length === 0 || width < 1 || height < 1) {
        continue;
      }
      const { image, raster } = this.emptied(context, place, width, height);
      for (const curve of dense) {
        const axis = this.axisOf(pane, curve.side);
        if (curve.trace.kind === "columns") {
          raster.fill(curve.trace, pane.x, axis, this.pixel(curve.colour), thickness);
        }
      }
      const [first, rows] = raster.drawn();
      if (rows > 0) {
        // The canvas is empty: only the rows drawn on are copied to it.
        const [left, top] = [Math.round(pane.box.left * picture.ratio), Math.round(pane.box.top * picture.ratio)];
        context.putImageData(image, left, top, 0, first, width, rows);
      }
    }
  }

  /** The pixels of the pane of place `place`, emptied. New memory for each drawing would be some megabytes a frame. */
  private emptied(context: CanvasRenderingContext2D, place: number, width: number, height: number): FilledPane {
    const kept = this.filledPanes[place];
    if (kept !== undefined && kept.raster.width === width && kept.raster.height === height) {
      kept.raster.clear();
      return kept;
    }
    const image = context.createImageData(width, height);
    const made = { image, raster: new Raster(width, height, new Uint32Array(image.data.buffer)) };
    this.filledPanes[place] = made;
    return made;
  }

  /** The axis of a side of a pane. */
  private axisOf(pane: PanePicture, side: "left" | "right"): AxisScale {
    return (side === "right" ? (pane.right ?? pane.left) : pane.left).scale;
  }

  /** The sparse curves of one pane, stroked inside its frame. */
  private stroked(context: CanvasRenderingContext2D, pane: PanePicture): void {
    const { box } = pane;
    context.save();
    context.beginPath();
    context.rect(box.left, box.top, box.width, box.height);
    context.clip();
    context.lineWidth = LINE;
    // Round joins are an arc to fill at each of thousands of points; at this width they look the same.
    context.lineJoin = "bevel";
    for (const curve of pane.curves) {
      if (curve.trace.kind === "samples") {
        context.strokeStyle = curve.colour;
        this.line(context, pane, curve.trace, this.axisOf(pane, curve.side), curve.marked === true);
      }
    }
    context.restore();
  }

  /** One sparse curve; a value that is no number breaks the line, and a lone row is a dot. */
  private line(
    context: CanvasRenderingContext2D,
    pane: PanePicture,
    trace: Samples,
    y: AxisScale,
    marked: boolean,
  ): void {
    const { box, x } = pane;
    const points = Array.from(trace.y, (value, place): Dot => {
      const across = box.left + x.share(trace.x[place] ?? Number.NaN) * box.width;
      return [across, box.top + (1 - y.share(value)) * box.height];
    });
    const runs = Polyline.runs(points, box);
    context.beginPath();
    for (const [first, ...rest] of runs) {
      if (first === undefined) {
        continue;
      }
      context.moveTo(...first);
      context.lineTo(first[0] + 0.01, first[1]);
      for (const point of rest) {
        context.lineTo(...point);
      }
    }
    context.stroke();
    // Marked curves show every row as a dot; others only the rows that stand alone.
    this.dots(context, marked ? runs.flatMap((run) => run.map((point) => [point])) : runs);
  }

  /** The rows that stand alone: a line needs two, so each is a dot. */
  private dots(context: CanvasRenderingContext2D, runs: readonly Dot[][]): void {
    context.fillStyle = context.strokeStyle;
    for (const [first, second] of runs) {
      if (first !== undefined && second === undefined) {
        context.beginPath();
        context.arc(...first, DOT, 0, 2 * Math.PI);
        context.fill();
      }
    }
  }
}
