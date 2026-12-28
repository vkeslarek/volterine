/** The geometry of a chart of reflections: where a reflection stands, what it means, and the lines behind it. */

import { Quantity } from "../model/Quantity";

/** A reflection coefficient, as its two parts. */
export interface Gamma {
  readonly re: number;
  readonly im: number;
}

/** An impedance in ohms. */
export interface Impedance {
  readonly resistance: number;
  readonly reactance: number;
}

/** A circle of a grid, in the plane of the reflections. */
export interface GridCircle {
  readonly re: number;
  readonly im: number;
  readonly radius: number;
}

/** The values the grid of a Smith chart draws, as multiples of the reference impedance. */
export const RESISTANCES = [0, 0.2, 0.5, 1, 2, 5] as const;
export const REACTANCES = [0.2, 0.5, 1, 2, 5] as const;

/** Reflections. */
export class Reflections {
  /** The reflection of a magnitude and an angle in degrees. */
  public static of(magnitude: number, degrees: number): Gamma {
    const angle = (degrees * Math.PI) / 180;
    return { re: magnitude * Math.cos(angle), im: magnitude * Math.sin(angle) };
  }

  /** The impedance that reflects `gamma` against `reference` ohms; an open circuit is infinite. */
  public static impedance(gamma: Gamma, reference: number): Impedance {
    const under = (1 - gamma.re) ** 2 + gamma.im ** 2;
    if (under < 1e-24) {
      return { resistance: Number.POSITIVE_INFINITY, reactance: 0 };
    }
    const resistance = (1 - gamma.re ** 2 - gamma.im ** 2) / under;
    return { resistance: resistance * reference, reactance: ((2 * gamma.im) / under) * reference };
  }

  /** The impedance as it is read, each part with its prefix and unit: `125 Ω − j353.4 mΩ`. */
  public static written(impedance: Impedance): string {
    const [resistance, reactance] = [impedance.resistance, Math.abs(impedance.reactance)];
    const sign = impedance.reactance < 0 ? "−" : "+";
    return `${Quantity.written(resistance, "Ω")} ${sign} j${Quantity.written(reactance, "Ω")}`;
  }

  /** The circle on which the resistance is `times` the reference. */
  public static resistanceCircle(times: number): GridCircle {
    return { re: times / (1 + times), im: 0, radius: 1 / (1 + times) };
  }

  /** The circles on which the reactance is `times` the reference, above and below the axis. */
  public static reactanceCircles(times: number): GridCircle[] {
    return [1, -1].map((side) => ({ re: 1, im: side / times, radius: 1 / times }));
  }

  /** The place of the trajectory point nearest to `at`, over several trajectories; none when there is no point. */
  public static nearest(
    trajectories: readonly (readonly Gamma[])[],
    at: Gamma,
  ): { readonly trajectory: number; readonly place: number } | undefined {
    let best: { trajectory: number; place: number; distance: number } | undefined;
    for (const [trajectory, points] of trajectories.entries()) {
      for (const [place, point] of points.entries()) {
        const distance = Math.hypot(point.re - at.re, point.im - at.im);
        if (best === undefined || distance < best.distance) {
          best = { trajectory, place, distance };
        }
      }
    }
    return best === undefined ? undefined : { trajectory: best.trajectory, place: best.place };
  }
}
