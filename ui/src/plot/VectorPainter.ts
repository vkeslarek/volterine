/**
 * A plot as it is seen, written as SVG: the legend, the frames with their ticks, the curves as drawn (dense ones as the
 * least and the greatest of each column), the cursors and markers, and the measurements under it. A PNG is this
 * picture painted by the browser.
 */

import type { AxisScale } from "./AxisScale";
import {
  Corners,
  type Box,
  type CurvePicture,
  type PanePicture,
  type Picture,
  type Side,
  type SidePicture,
} from "./Picture";
import { Polyline, type Dot } from "./Polyline";
import type { Columns } from "./Trace";
import { Tracks } from "./Track";

/** A line of a cursor or a marker. */
export interface PaintedMark {
  readonly name: string;
  readonly x: number;
  readonly top: number;
  readonly bottom: number;
  /** The height its name is written at. */
  readonly nameAt: number;
  /** Whether its name is written here; it is when nothing says otherwise. */
  readonly lettered?: boolean;
}

/** What a picture holds beyond the plot. */
export interface Scene {
  readonly picture: Picture;
  readonly background: string;
  readonly legend: readonly { readonly name: string; readonly colour: string; readonly side?: Side | undefined }[];
  readonly marks: readonly PaintedMark[];
  /** Lines of text under the plot: the measurements. */
  readonly notes: readonly string[];
}

/** The height of a line of text. */
const LINE = 16;
/** Pixels of the PNG to one of the picture. */
const SHARP = 2;

/** Writing SVG and PNG. */
export class VectorPainter {
  /** The size of the picture of `scene`. */
  public static size(scene: Scene): { width: number; height: number } {
    const { picture, notes } = scene;
    const lines = notes.length + VectorPainter.rows(scene);
    return { width: picture.width, height: picture.height + LINE * lines + 4 };
  }

  /** The rows the legend takes. */
  private static rows(scene: Scene): number {
    return (VectorPainter.placed(scene).at(-1)?.row ?? 0) + 1;
  }

  /** Where each name of the legend stands: it goes on in a new row where the picture ends. */
  private static placed({ legend, picture }: Scene) {
    let left = 8;
    let row = 0;
    return legend.map(({ name: called, colour, side }) => {
      // An arrow towards the axis the curve is read on.
      const name = side === undefined ? called : side === "left" ? `\u25c2 ${called}` : `${called} \u25b8`;
      const width = 24 + name.length * 7;
      if (left > 8 && left + width > picture.width) {
        left = 8;
        row += 1;
      }
      const at = left;
      left += width;
      return { name, colour, at, row };
    });
  }

  /** `scene` as an SVG document. */
  public static svg(scene: Scene): string {
    const { picture, background } = scene;
    const { width, height } = VectorPainter.size(scene);
    const { text, font } = picture.ink;
    const panes = picture.panes.map((pane, place) => VectorPainter.pane(picture, pane, place));
    const corners = Corners.of(picture).map(([right, top]) =>
      VectorPainter.text(picture.mark ?? "", right, top + 10, "end", text),
    );
    const head = LINE * VectorPainter.rows(scene);
    const notes = scene.notes.map((note, place) =>
      VectorPainter.text(note, 8, head + picture.height + LINE * (place + 1), "start", text),
    );
    const size = font.split(" ")[0] ?? "11px";
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" `,
      `viewBox="0 0 ${String(width)} ${String(height)}" font-family="monospace" font-size="${size}">`,
      `<rect width="100%" height="100%" fill="${background}"/>`,
      `<g transform="translate(0 ${String(head)})">`,
      ...panes,
      ...corners,
      ...VectorPainter.marks(scene),
      `</g>`,
      ...VectorPainter.legend(scene),
      ...notes,
      `</svg>`,
    ].join("");
  }

  /** The PNG of `scene`, painted from its SVG. */
  public static async png(scene: Scene): Promise<Blob> {
    const url = URL.createObjectURL(new Blob([VectorPainter.svg(scene)], { type: "image/svg+xml" }));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const { width, height } = VectorPainter.size(scene);
      const canvas = new OffscreenCanvas(width * SHARP, height * SHARP);
      canvas.getContext("2d")?.drawImage(image, 0, 0, width * SHARP, height * SHARP);
      return await canvas.convertToBlob({ type: "image/png" });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** The names of the curves over the plot, each with its colour. */
  private static legend(scene: Scene): string[] {
    const ink = scene.picture.ink.text;
    return VectorPainter.placed(scene).flatMap(({ name, colour, at, row }) => [
      `<rect x="${String(at)}" y="${String(4 + LINE * row)}" width="10" height="10" fill="${colour}"/>`,
      VectorPainter.text(name, at + 14, 13 + LINE * row, "start", ink),
    ]);
  }

  /** The cursors and markers. */
  private static marks({ marks, picture }: Scene): string[] {
    return marks.flatMap(({ name, x, top, bottom, nameAt, lettered }) => [
      `<line x1="${String(x)}" x2="${String(x)}" y1="${String(top)}" y2="${String(bottom)}" `,
      `stroke="${picture.ink.text}" stroke-dasharray="4 3"/>`,
      ...(lettered === false ? [] : [VectorPainter.text(name, x + 4, nameAt, "start", picture.ink.text)]),
    ]);
  }

  /** One frame with its grid, ticks, titles and curves. */
  private static pane(picture: Picture, pane: PanePicture, place: number): string {
    const { box } = pane;
    const { text, line } = picture.ink;
    const bottom = box.top + box.height;
    const across = pane.ticks.map((tick) => box.left + tick.share * box.width);
    const down = pane.left.ticks.map((tick) => box.top + (1 - tick.share) * box.height);
    const grid = [
      ...across.map((x) => `M${String(x)} ${String(box.top)}V${String(bottom)}`),
      ...down.map((y) => `M${String(box.left)} ${String(y)}h${String(box.width)}`),
    ].join("");
    const labels = pane.labelled
      ? pane.ticks.map((tick, each) => VectorPainter.text(tick.label, across[each] ?? 0, bottom + 15, "middle", text))
      : [];
    const clip = `clip${String(place)}`;
    const rectangle = `x="${String(box.left)}" y="${String(box.top)}" width="${String(box.width)}" height="${String(box.height)}"`;
    return [
      `<path d="${grid}" stroke="${line}" fill="none"/>`,
      `<rect ${rectangle} stroke="${line}" fill="none"/>`,
      ...labels,
      ...VectorPainter.side(box, pane.left, "left", text),
      ...(pane.right === undefined ? [] : VectorPainter.side(box, pane.right, "right", text)),
      `<clipPath id="${clip}"><rect ${rectangle}/></clipPath>`,
      `<g clip-path="url(#${clip})" fill="none" stroke-width="1.6" stroke-linejoin="round">`,
      ...pane.curves.map((curve) => VectorPainter.curve(pane, curve)),
      `</g>`,
      ...VectorPainter.track(picture, pane),
    ].join("");
  }

  /** The name of a track and what is drawn of it beside the line of a bit. */
  private static track(picture: Picture, { box, x, track }: PanePicture): string[] {
    if (track === undefined) {
      return [];
    }
    const [top, bottom, middle] = [box.top + 3, box.top + box.height - 3, box.top + box.height / 2 + 4];
    const { text } = picture.ink;
    const bands = Tracks.bands(track, box, x).flatMap((band) => {
      const written =
        band.text === undefined
          ? []
          : [VectorPainter.text(band.text, (band.left + band.right) / 2, middle, "middle", text)];
      if (band.kind === "changing") {
        const size = `width="${String(band.right - band.left)}" height="${String(bottom - top)}"`;
        return [`<rect x="${String(band.left)}" y="${String(top)}" ${size} fill="${track.colour}"/>`];
      }
      const path =
        band.kind === "value"
          ? `M${Tracks.hexagon(band, top, bottom)
              .map((corner) => corner.join(" "))
              .join("L")}Z`
          : Tracks.hatching(band, top, bottom)
              .map(([x1, y1, x2, y2]) => `M${String(x1)} ${String(y1)}L${String(x2)} ${String(y2)}`)
              .join("");
      const stroke = band.kind === "value" ? track.colour : text;
      return [`<path d="${path}" stroke="${stroke}" fill="none"/>`, ...written];
    });
    return [VectorPainter.text(track.name, box.left - 6, middle, "end", text), ...bands];
  }

  /** The numbers and title of one vertical axis. */
  private static side(box: Box, axis: SidePicture, side: "left" | "right", colour: string): string[] {
    const edge = side === "left" ? box.left - 6 : box.left + box.width + 6;
    const anchor = side === "left" ? "end" : "start";
    const ticks = axis.ticks.map((tick) =>
      VectorPainter.text(tick.label, edge, box.top + (1 - tick.share) * box.height + 4, anchor, colour),
    );
    return [...ticks, VectorPainter.text(axis.title, edge, box.top - 7, anchor, colour)];
  }

  /** One curve as a path. */
  private static curve(pane: PanePicture, { trace, side, colour, marked }: CurvePicture): string {
    const scale = (side === "right" ? (pane.right ?? pane.left) : pane.left).scale;
    const dots =
      trace.kind === "samples"
        ? Array.from(trace.y, (value, place): Dot => VectorPainter.dot(pane, scale, trace.x[place] ?? NaN, value))
        : VectorPainter.columns(pane, scale, trace);
    const runs = Polyline.runs(dots, pane.box);
    const path = runs
      .map((run) => run.map(([x, y], place) => `${place === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`).join(""))
      .join("");
    // A lone row is a dot: a path of one point draws nothing.
    const lone = runs
      .flatMap((run) => (marked === true ? run : run.length === 1 ? run : []))
      .map(([x, y]) => `<circle cx="${String(x)}" cy="${String(y)}" r="2.5" fill="${colour}"/>`);
    return `<path d="${path}" stroke="${colour}"/>${lone.join("")}`;
  }

  /** The place of a value of a curve. */
  private static dot(pane: PanePicture, y: AxisScale, at: number, value: number): Dot {
    const { box, x } = pane;
    return [box.left + x.share(at) * box.width, box.top + (1 - y.share(value)) * box.height];
  }

  /**
   * The least and the greatest of each column of a dense curve, one after the other. As on the screen, what is zero or
   * below lies under the foot of a logarithmic axis.
   */
  private static columns(pane: PanePicture, y: AxisScale, trace: Columns): Dot[] {
    const { from, to, logarithmic } = trace.span;
    const count = trace.least.length;
    // One length of the axis under its foot: out of the frame, which cuts it.
    const placed = (value: number): number => (y.logarithmic && value <= 0 ? y.value(-1) : value);
    return Array.from(trace.least, (least, place) => {
      const share = (place + 0.5) / count;
      const at = logarithmic ? from * (to / from) ** share : from + (to - from) * share;
      const greatest = placed(trace.greatest[place] ?? NaN);
      return [VectorPainter.dot(pane, y, at, placed(least)), VectorPainter.dot(pane, y, at, greatest)];
    }).flat();
  }

  /** A line of text. */
  private static text(content: string, x: number, y: number, anchor: string, colour: string): string {
    const escaped = content.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return `<text x="${String(x)}" y="${String(y)}" text-anchor="${anchor}" fill="${colour}">${escaped}</text>`;
  }
}
