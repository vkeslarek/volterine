/**
 * A curve of a plot names what it shows, not where it is in one result: nets are found again by their label or by a
 * terminal they join, so that a run of a changed drawing keeps each curve on its net.
 */

import type { Signal, SignalKind } from "./ResultAnswers";

/** What a curve shows. */
export interface CurveName {
  readonly name: string;
  readonly kind: SignalKind;
  readonly terminals: readonly string[];
}

/** A curve of a plot, with its colour by number. */
export interface Curve extends CurveName {
  readonly colour: number;
}

/** The most curves a plot starts with. */
const MOST_AT_FIRST = 6;

/** Finding and naming curves. */
export class Curves {
  /** Whether two names are of one quantity: a voltage probe and the net it sits on are one. */
  public static same(one: CurveName, other: CurveName): boolean {
    if (one.kind === "current" || other.kind === "current") {
      return one.kind === other.kind && one.terminals[0] === other.terminals[0];
    }
    return one.terminals.some((terminal) => other.terminals.includes(terminal)) || Curves.labelled(one, other);
  }

  /** The signal of `signals` that `curve` shows; none when the result lacks it. */
  public static find(curve: CurveName, signals: readonly Signal[]): Signal | undefined {
    if (curve.kind === "current") {
      const currents = signals.filter((signal) => signal.kind === "current");
      return (
        currents.find((signal) => signal.terminals[0] === curve.terminals[0]) ??
        currents.find((signal) => signal.name === curve.name && curve.terminals.length === 0)
      );
    }
    const nets = signals.filter((signal) => signal.kind !== "current");
    const [anchor] = curve.terminals;
    return (
      nets.find((signal) => signal.kind === curve.kind && signal.name === curve.name && Curves.shares(signal, curve)) ??
      nets.find((signal) => signal.kind === "net" && Curves.labelled(signal, curve)) ??
      nets.find((signal) => anchor !== undefined && signal.terminals.includes(anchor)) ??
      nets.find((signal) => Curves.shares(signal, curve))
    );
  }

  /** The curves a plot starts with: the probes; without probes, the named nets; at most six. */
  public static first(signals: readonly Signal[]): Curve[] {
    const probes = signals.filter((signal) => signal.kind !== "net");
    const nets = signals.filter((signal) => signal.kind === "net");
    const labelled = nets.filter((signal) => Curves.isLabel(signal.name));
    const chosen = probes.length > 0 ? probes : labelled.length > 0 ? labelled : nets;
    return chosen.slice(0, MOST_AT_FIRST).map((signal, colour) => ({ ...Curves.of(signal), colour }));
  }

  /** The name of the curve of a signal. */
  public static of(signal: Signal): CurveName {
    return { name: signal.name, kind: signal.kind, terminals: signal.terminals };
  }

  /** The least colour no curve of `curves` has. */
  public static freeColour(curves: readonly Curve[]): number {
    const taken = new Set(curves.map((curve) => curve.colour));
    let colour = 0;
    while (taken.has(colour)) {
      colour += 1;
    }
    return colour;
  }

  /** Whether a name is one the person gave: a made net goes by a terminal, which has a dot. */
  private static isLabel(name: string): boolean {
    return !name.includes(".");
  }

  /** Whether both are nets of one label. */
  private static labelled(one: CurveName, other: CurveName): boolean {
    return one.kind === "net" && other.kind === "net" && one.name === other.name && Curves.isLabel(one.name);
  }

  /** Whether two names join a terminal. */
  private static shares(one: CurveName, other: CurveName): boolean {
    return (
      one.terminals.some((terminal) => other.terminals.includes(terminal)) ||
      (one.terminals.length === 0 && other.terminals.length === 0)
    );
  }
}
