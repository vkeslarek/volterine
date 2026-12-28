/** What a new path of wire must keep off: pins and wires of other nets, and the bodies of the parts. */

import { Geometry, type Box, type Point, type Segment } from "./Geometry";

/** Marks a place that more than one net owns, so that it is closed to every net. */
const SHARED = "shared";

/** The places a route may not use, each with the net that owns it. */
export class Obstacles {
  /** Points no other net may touch: pins, marks and wire ends. */
  private readonly pins = new Map<string, string>();
  /** Points inside level wires: another net may only cross them going up or down. */
  private readonly level = new Map<string, string>();
  /** Points inside upright wires: another net may only cross them going across. */
  private readonly upright = new Map<string, string>();
  /** The points under a part. */
  private readonly bodies = new Set<string>();

  /** A terminal, label or ground of `net`. */
  public pin(point: Point, net: string): void {
    Obstacles.own(this.pins, point, net);
  }

  /** A wire of `net`. */
  public wire(wire: Segment, net: string): void {
    const [start, end] = Geometry.ends(wire);
    this.pin(start, net);
    this.pin(end, net);
    const across = wire[1] === wire[3];
    const [from, to] = across ? [wire[0], wire[2]] : [wire[1], wire[3]];
    for (let value = from + 1; value < to; value += 1) {
      const point: Point = across ? [value, wire[1]] : [wire[0], value];
      Obstacles.own(across ? this.level : this.upright, point, net);
    }
  }

  /** The body of a part. */
  public body(box: Box): void {
    for (let x = Math.ceil(box[0]); x <= Math.floor(box[2]); x += 1) {
      for (let y = Math.ceil(box[1]); y <= Math.floor(box[3]); y += 1) {
        this.bodies.add(Geometry.key([x, y]));
      }
    }
  }

  /** Whether `net` may not end or turn here: another net's pin, or a wire it would join. */
  public isClosed(point: Point, net: string): boolean {
    const key = Geometry.key(point);
    return [this.pins, this.level, this.upright].some((places) => Obstacles.taken(places, key, net));
  }

  /** Whether `net` may pass this point going `across` or up and down. */
  public passes(point: Point, net: string, across: boolean): boolean {
    const key = Geometry.key(point);
    const along = across ? this.level : this.upright;
    return !Obstacles.taken(this.pins, key, net) && !Obstacles.taken(along, key, net);
  }

  /** Whether a wire of another net runs here, so that passing crosses it. */
  public isCrossing(point: Point, net: string): boolean {
    const key = Geometry.key(point);
    return Obstacles.taken(this.level, key, net) || Obstacles.taken(this.upright, key, net);
  }

  /** Whether a part lies on the point. */
  public isCovered(point: Point): boolean {
    return this.bodies.has(Geometry.key(point));
  }

  /** Notes that `net` owns a place. */
  private static own(places: Map<string, string>, point: Point, net: string): void {
    const key = Geometry.key(point);
    const found = places.get(key);
    places.set(key, found === undefined || found === net ? net : SHARED);
  }

  /** Whether a net other than `net` owns a place. */
  private static taken(places: ReadonlyMap<string, string>, key: string, net: string): boolean {
    const found = places.get(key);
    return found !== undefined && found !== net;
  }
}
