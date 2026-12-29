/**
 * A curve of a plot holds what the person chose: a probe, a net or a terminal of a part, each by an identity that lives
 * through a rename and a move. Its name, and the signal of a result that it shows, are read from the drawing at the
 * moment of showing (`Subjects`).
 */

import type { NumberForm } from "./Levels";
import type { Signal } from "./ResultAnswers";

/** What the person chose. Terminals are told as `identity of the part.port`. */
export type Subject =
  | { readonly kind: "probe"; readonly id: string }
  | { readonly kind: "terminal"; readonly terminal: string }
  /** A signal that is nothing of the drawing, as a noise density or an S parameter: its name tells it. */
  | { readonly kind: "quantity"; readonly name: string }
  /** A curve computed from others, as the person wrote it. */
  | { readonly kind: "expression"; readonly text: string }
  /** The terminals the net had when it was chosen, and the name its labels gave. */
  | { readonly kind: "net"; readonly terminals: readonly string[]; readonly label: string | undefined };

/** A choice, with what it was called when it was made: said only of one that is no longer on the drawing. */
export interface CurveName {
  readonly subject: Subject;
  readonly called: string;
}

/** A curve of a plot, with its colour by number. */
export interface Curve extends CurveName {
  readonly colour: number;
  /** The form a bus is written in; absent for the first of them. */
  readonly form?: NumberForm;
}

/** The most curves a plot starts with. */
const MOST_AT_FIRST = 6;

/** Finding and naming curves. */
export class Curves {
  /** Whether two curves hold one choice. Two probes on one net are two choices. */
  public static same(one: CurveName, other: CurveName): boolean {
    const [left, right] = [one.subject, other.subject];
    if (left.kind === "probe") {
      return right.kind === "probe" && left.id === right.id;
    }
    if (left.kind === "terminal") {
      return right.kind === "terminal" && left.terminal === right.terminal;
    }
    if (left.kind === "expression") {
      return right.kind === "expression" && left.text === right.text;
    }
    if (left.kind === "quantity") {
      return right.kind === "quantity" && left.name === right.name;
    }
    if (right.kind !== "net") {
      return false;
    }
    const labelled = left.label !== undefined && left.label === right.label;
    return labelled || left.terminals.some((terminal) => right.terminals.includes(terminal));
  }

  /** A text that tells a curve from the others of its plot. */
  public static key({ subject }: CurveName): string {
    return JSON.stringify(subject);
  }

  /** The curves a plot starts with: the probes; without probes, the named nets; at most six. */
  public static first(signals: readonly Signal[]): Curve[] {
    const probes = signals.filter((signal) => signal.kind !== "net");
    const nets = signals.filter((signal) => signal.kind === "net");
    const labelled = nets.filter((signal) => Curves.isLabel(signal.name));
    const chosen = probes.length > 0 ? probes : labelled.length > 0 ? labelled : nets;
    return chosen.slice(0, MOST_AT_FIRST).map((signal, colour) => ({ ...Curves.of(signal), colour }));
  }

  /** The choice that a signal of a result is of: its probe, else its net or terminal. */
  public static of(signal: Signal): CurveName {
    const { name, terminals, probe } = signal;
    if (probe !== undefined) {
      return { subject: { kind: "probe", id: probe }, called: name };
    }
    if (signal.kind === "quantity") {
      return { subject: { kind: "quantity", name }, called: name };
    }
    if (signal.kind === "current") {
      return { subject: { kind: "terminal", terminal: terminals[0] ?? "" }, called: name };
    }
    const label = Curves.isLabel(name) ? name : undefined;
    return { subject: { kind: "net", terminals, label }, called: name };
  }

  /** The choice of a curve computed from others. */
  public static computed(text: string): CurveName {
    return { subject: { kind: "expression", text }, called: text };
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
}
