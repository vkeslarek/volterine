/** The results of a project as the core tells them, typed and read. */

import type { Json } from "./Json";

/** The analyses, in the order their tabs stand. */
export const RESULT_ANALYSES = ["op", "dc", "ac", "transient"] as const;

/** One analysis with a result. */
export type ResultAnalysis = (typeof RESULT_ANALYSES)[number];

/** Where the run of a result is. */
export const RESULT_STATES = ["running", "done", "stopped", "disk", "failed"] as const;

/** What a signal is of: a net, or what a probe reads. */
export const SIGNAL_KINDS = ["net", "voltage", "current"] as const;

/** One kind of signal. */
export type SignalKind = (typeof SIGNAL_KINDS)[number];

/** One signal of a result. */
export interface Signal {
  readonly name: string;
  readonly unit: string;
  readonly kind: SignalKind;
  /** By the identity of their parts. */
  readonly terminals: readonly string[];
  /** The identity of the probe that reads it; none for a net. */
  readonly probe: string | undefined;
  readonly column: number;
  readonly phase: number | undefined;
  readonly unwrapped: number | undefined;
}

/** One value of an operating point. */
export interface Reading {
  readonly signal: Signal;
  readonly value: number | undefined;
}

/** The scale the rows stand on. */
export interface ScaleName {
  readonly name: string;
  readonly unit: string;
  readonly logarithmic: boolean;
}

/** One result. */
export interface ResultSummary {
  readonly analysis: ResultAnalysis;
  readonly run: string;
  /** Absent when the result cannot be read. */
  readonly state: (typeof RESULT_STATES)[number] | undefined;
  readonly rows: number;
  readonly reach: readonly [number, number] | undefined;
  readonly scale: ScaleName | undefined;
  readonly signals: readonly Signal[];
  readonly readings: readonly Reading[];
  readonly notes: readonly string[];
  readonly elapsed: number;
  readonly stale: boolean;
  /** Why the result cannot be read. */
  readonly gone: string | undefined;
}

/** Readers of the answers about results. */
export class ResultAnswers {
  /** The results of a project. */
  public static list(json: Json): ResultSummary[] {
    return json.field("results").list((each) => ResultAnswers.summary(each));
  }

  /** The values of the columns asked for at one place; a value that is no number is `NaN`. */
  public static values(json: Json): number[] {
    return json.list((value) => (value.isEmpty() ? Number.NaN : value.number()));
  }

  /** One result. */
  private static summary(json: Json): ResultSummary {
    return {
      analysis: json.field("analysis").choice(RESULT_ANALYSES),
      run: json.field("run").text(),
      state: json.field("state").optional((state) => state.choice(RESULT_STATES)),
      rows: json.field("rows").number(),
      reach: json.field("reach").optional((reach) => {
        const [from = 0, to = 0] = reach.list((end) => end.number());
        return [from, to] as const;
      }),
      scale: json.field("scale").optional((scale) => ({
        name: scale.field("name").text(),
        unit: scale.field("unit").text(),
        logarithmic: scale.field("logarithmic").boolean(),
      })),
      signals: json.field("signals").list((signal) => ResultAnswers.signal(signal)),
      readings: json.field("readings").list((reading) => ({
        signal: ResultAnswers.signal(reading.field("signal")),
        value: reading.field("value").optional((value) => value.number()),
      })),
      notes: json.field("notes").list((note) => note.text()),
      elapsed: json.field("elapsed").number(),
      stale: json.field("stale").boolean(),
      gone: json.field("gone").optional((gone) => gone.text()),
    };
  }

  /** One signal. */
  private static signal(json: Json): Signal {
    return {
      name: json.field("name").text(),
      unit: json.field("unit").text(),
      kind: json.field("kind").choice(SIGNAL_KINDS),
      probe: json.field("probe").optional((probe) => probe.text()),
      terminals: json.field("terminals").list((terminal) => terminal.text()),
      column: json.field("column").number(),
      phase: json.field("phase").optional((phase) => phase.number()),
      unwrapped: json.field("unwrapped").optional((unwrapped) => unwrapped.number()),
    };
  }
}
