/** The results of a project as the core tells them, typed and read. */

import { FastWords, type FastMark } from "./FastWords";
import { ANALYSES } from "./Design";
import type { Json } from "./Json";

/** The analyses, in the order their tabs stand. */
export const RESULT_ANALYSES = ANALYSES;

/** One analysis with a result. */
export type ResultAnalysis = (typeof RESULT_ANALYSES)[number];

/** Where the run of a result is. */
export const RESULT_STATES = ["running", "done", "stopped", "disk", "failed"] as const;

/** What a signal is of: a net, or what a probe reads. */
export const SIGNAL_KINDS = ["net", "voltage", "current", "quantity"] as const;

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
  /** With states, the column of what each wire holds; `column` has the number they say, and none where they say none. */
  readonly coded?: number | undefined;
  readonly phase: number | undefined;
  readonly unwrapped: number | undefined;
  /** What it holds, when it is one of a few things, as written. */
  readonly states?: readonly string[] | undefined;
  /** The bits of a digital signal; absent for an analog one. */
  readonly bits?: number;
  /** The varied value of a curve of a family. */
  readonly varied?: number;
}

/** One value of an operating point. */
export interface Reading {
  readonly signal: Signal;
  readonly value: number | undefined;
  /** With states, what each wire holds. */
  readonly coded?: number | undefined;
}

/** The scale the rows stand on. */
export interface ScaleName {
  readonly name: string;
  readonly unit: string;
  readonly logarithmic: boolean;
}

/** A cell of a table: a number, or a word. */
export type TableValue = number | string;

/** The table of an analysis that gives one. */
export interface ResultTable {
  readonly columns: readonly { readonly title: string; readonly unit: string }[];
  readonly rows: readonly (readonly TableValue[])[];
}

/** One result. */
export interface ResultSummary {
  readonly table: ResultTable | undefined;
  /** The reference impedance of each port of an S-parameter result. */
  readonly references: readonly number[];
  readonly analysis: ResultAnalysis;
  readonly run: string;
  /** Which run of its analysis it is, never used twice in a project. */
  readonly number?: number | undefined;
  /** The name the person gave it. */
  readonly name?: string | undefined;
  /** When it was run, in seconds since 1970; 0 where that was not kept. */
  readonly time?: number | undefined;
  /** The bytes its files take on the disk. */
  readonly bytes?: number | undefined;
  /** Absent when the result cannot be read. */
  readonly state: (typeof RESULT_STATES)[number] | undefined;
  readonly rows: number;
  readonly reach: readonly [number, number] | undefined;
  readonly scale: ScaleName | undefined;
  readonly signals: readonly Signal[];
  readonly readings: readonly Reading[];
  readonly notes: readonly string[];
  /** The ends of the scale of the whole run asked for, while it goes. */
  readonly span?: readonly [number, number] | undefined;
  /** Whether the run goes, or went, until it was stopped. */
  readonly endless?: boolean | undefined;
  /** The seconds such a run goes at a time: it keeps the last ten. */
  readonly stretch?: number | undefined;
  /** The time of the first row such a run keeps, once it dropped the ones before. */
  readonly keptFrom?: number | undefined;
  /** From where to where a live run kept the peaks of its rows and not each of them; without `to` it still does. */
  readonly peaks?: { readonly from: number; readonly to?: number | undefined } | undefined;
  /** What a result of a fast run says of itself; absent for a precise one. */
  readonly fast?: FastMark | undefined;
  readonly elapsed: number;
  readonly stale: boolean;
  /** Why the result cannot be read. */
  readonly gone: string | undefined;
  /** Whether a run of this analysis failed after the one that gave it. */
  readonly superseded: boolean;
}

/** What an operating point says beyond its readings: the parts' currents and the terminals that were on ground. */
export interface OperatingParts {
  /** `identity.port` of each terminal that was on ground. */
  readonly grounded: readonly string[];
  /** The current into the first terminal of each part, by identity; absent where there is none. */
  readonly currents: ReadonlyMap<string, number | undefined>;
}

/** That file of one run, or why it cannot be read. */
export type OperatingData =
  | { readonly run: string; readonly parts: OperatingParts; readonly gone?: undefined }
  | { readonly run: string; readonly parts?: undefined; readonly gone: string };

/** A value a model reports. */
export interface ModelValue {
  readonly name: string;
  readonly value: number | undefined;
  readonly about: string;
}

/** Where the values of a part's model are: they are read once someone looks. */
export const MODEL_STATES = ["fetching", "ready", "failed", "stopped"] as const;

/** One line of the panel: what it is and its number, absent until it is read or when there is none. */
export interface DeviceLine {
  readonly name: string;
  readonly title: string;
  readonly unit: string;
  readonly value: number | undefined;
  /** What the pointer tells of the line, when its title does not say all. */
  readonly hint?: string | undefined;
  /** Why a value the model has is not shown. */
  readonly held?: string | undefined;
}

/** What is shown of one part at an operating point. */
export interface DeviceReadout {
  /** The currents into the terminals of a part of more than two and the voltages between them, from the circuit. */
  readonly terminals: readonly DeviceLine[];
  /** The values of the model shown first. */
  readonly main: readonly DeviceLine[];
  /** The region, for a model that has a rule. */
  readonly region:
    { readonly say: string | undefined; readonly limit: string; readonly held?: string | undefined } | undefined;
  readonly all: readonly ModelValue[];
  /** The voltages the model reports inside its series resistances. */
  readonly inside: readonly ModelValue[];
  readonly state: (typeof MODEL_STATES)[number];
  /** What the reading is doing while it goes, or why it failed. */
  readonly said: string | undefined;
}

/** Readers of the answers about results. */
export class ResultAnswers {
  /** The results of a project. */
  public static list(json: Json): ResultSummary[] {
    return json.field("results").list((each) => ResultAnswers.summary(each));
  }

  /** The live run of a project, when there is one. */
  public static live(json: Json): ResultSummary | undefined {
    return json.field("live").optional((each) => ResultAnswers.summary(each));
  }

  /** The parts of an operating point. */
  public static operating(json: Json): OperatingParts {
    const currents = json.field("parts").list((part) => {
      const current = part.field("current").optional((value) => value.number());
      return [part.field("id").text(), current] as const;
    });
    return { grounded: json.field("grounded").list((each) => each.text()), currents: new Map(currents) };
  }

  /** What is shown of one part; nothing when the operating point has no such part. */
  public static device(json: Json): DeviceReadout | undefined {
    return json.optional((device) => {
      const lines = (name: string): DeviceLine[] =>
        device.field(name).list((each) => ({
          name: each.field("name").text(),
          title: each.field("title").text(),
          unit: each.field("unit").text(),
          value: each.field("value").optional((value) => value.number()),
          hint: each.field("hint").optional((hint) => hint.text()),
          held: each.field("held").optional((held) => held.text()),
        }));
      const values = (name: string): ModelValue[] =>
        device.field(name).list((each) => ({
          name: each.field("name").text(),
          value: each.field("value").optional((value) => value.number()),
          about: each.field("about").optional((about) => about.text()) ?? "",
        }));
      const state = device.field("values");
      return {
        terminals: lines("terminals"),
        main: lines("main"),
        region: device.field("region").optional((region) => ({
          say: region.field("say").optional((say) => say.text()),
          limit: region.field("limit").text(),
          held: region.field("held").optional((held) => held.text()),
        })),
        all: values("all"),
        inside: values("inside"),
        state: state.field("state").choice(MODEL_STATES),
        said: state.field("said").optional((said) => said.text()),
      };
    });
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
      number: json.field("number").optional((number) => number.number()),
      name: json.field("name").optional((name) => name.text()),
      time: json.field("time").optional((time) => time.number()),
      bytes: json.field("bytes").optional((bytes) => bytes.number()),
      state: json.field("state").optional((state) => state.choice(RESULT_STATES)),
      rows: json.field("rows").number(),
      reach: json.field("reach").optional((reach) => {
        const [from = 0, to = 0] = reach.list((end) => end.number());
        return [from, to] as const;
      }),
      endless: json.field("endless").boolean(),
      stretch: json.field("stretch").optional((stretch) => stretch.number()),
      keptFrom: json.field("kept_from").optional((from) => from.number()),
      peaks: json.field("peaks").optional((peaks) => ({
        from: peaks.field("from").number(),
        to: peaks.field("to").optional((to) => to.number()),
      })),
      span: json.field("span").optional((span) => {
        const [from = 0, to = 0] = span.list((end) => end.number());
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
        coded: reading.field("coded").optional((value) => value.number()),
      })),
      notes: json.field("notes").list((note) => note.text()),
      table: json.field("table").optional((table) => ResultAnswers.table(table)),
      references: json.field("references").list((each) => each.number()),
      fast: json.field("fast").optional((fast) => FastWords.mark(fast)),
      elapsed: json.field("elapsed").number(),
      stale: json.field("stale").boolean(),
      gone: json.field("gone").optional((gone) => gone.text()),
      superseded: json.field("superseded").boolean(),
    };
  }

  /** A table. */
  private static table(json: Json): ResultTable {
    return {
      columns: json.field("columns").list((column) => ({
        title: column.field("title").text(),
        unit: column.field("unit").text(),
      })),
      rows: json.field("rows").list((row) => row.list((cell) => cell.numberOrText())),
    };
  }

  /** One signal. */
  public static signal(json: Json): Signal {
    const varied = json.field("varied").optional((value) => value.number());
    const bits = json.field("bits").optional((value) => value.number());
    return {
      ...(bits === undefined ? {} : { bits }),
      ...(varied === undefined ? {} : { varied }),
      name: json.field("name").text(),
      unit: json.field("unit").text(),
      kind: json.field("kind").choice(SIGNAL_KINDS),
      probe: json.field("probe").optional((probe) => probe.text()),
      terminals: json.field("terminals").list((terminal) => terminal.text()),
      column: json.field("column").number(),
      coded: json.field("coded").optional((value) => value.number()),
      phase: json.field("phase").optional((phase) => phase.number()),
      states: json.field("states").optional((value) => value.list((state) => state.text())),
      unwrapped: json.field("unwrapped").optional((unwrapped) => unwrapped.number()),
    };
  }
}
