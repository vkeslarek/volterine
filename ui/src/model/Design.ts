/** The drawing as data, as `design.json` holds it and the backend takes it, and its reader. */

import { Json } from "./Json";
import type { Point, Segment } from "./Geometry";

/** Params by name, each with its value as typed. */
export type Params = Readonly<Record<string, string>>;

/** The waveform of a source. */
export interface Waveform {
  readonly model: string;
  readonly params: Params;
}

/** One part on the sheet. */
export interface Component {
  /** What tells it from every other part, whatever its name. */
  readonly id: string;
  readonly name: string;
  readonly part: string;
  readonly model: string;
  readonly at: Point;
  readonly turn: number;
  readonly mirror: boolean;
  readonly params: Params;
  readonly waveform?: Waveform;
}

/** A name given to the net at a point. */
export interface Label {
  readonly name: string;
  readonly at: Point;
}

/** What a probe reads. */
export type Measures = "voltage" | "current";

/** A quantity to read, with its name. */
export interface Probe {
  /** As [`Component.id`]. */
  readonly id: string;
  readonly name: string;
  readonly measures: Measures;
  readonly terminal?: string;
  readonly at?: Point;
}

/** The temperature of a run, in °C, while the person writes none. */
export const TEMPERATURE = "27";

/** The analyses of the run dialog, in the order a run does them. */
export const ANALYSES = ["op", "dc", "ac", "transient", "noise", "sp", "pz", "tf", "sens", "pss"] as const;

/** One analysis. */
export type Analysis = (typeof ANALYSES)[number];

/** What a run records, when the person says; without a choice, every net up to 32 and the probes alone above. */
export const RECORDS = ["all", "probes"] as const;

/** One choice of what to record. */
export type RecordChoice = (typeof RECORDS)[number];

/** The settings of the run dialog, every value as typed. */
export interface RunSettings {
  readonly analysis: Analysis;
  readonly temperature: string;
  /** `max_step` is the largest step of the simulator; absent or empty leaves it to the simulator. */
  readonly transient: {
    readonly stop: string;
    readonly max_step?: string;
    /** Whether the run keeps only what is longer than the smallest detail; absent is precise. */
    readonly fast?: boolean;
    /** The smallest detail typed; absent or empty takes it from the plot. */
    readonly fast_step?: string;
    /** Whether the run goes until it is stopped, `stop` being the stretch it goes at a time. */
    readonly endless?: boolean;
    /** The simulated time such a run keeps; absent or empty keeps ten stretches. */
    readonly keep?: string;
  };
  readonly ac: { readonly from: string; readonly to: string; readonly per_decade: string };
  readonly dc: { readonly sweep: string; readonly from: string; readonly to: string; readonly step: string };
  readonly record?: RecordChoice;
  /** The analyses a run does; none ticked is the one chosen. */
  readonly ticked?: readonly Analysis[];
  /** What was typed or chosen in the form of an analysis of the catalog, by field. */
  readonly fields?: Readonly<Partial<Record<Analysis, Readonly<Record<string, string>>>>>;
}

/** A drawing and the settings of its runs. */
export interface Design {
  readonly format: string;
  readonly version: number;
  readonly components: readonly Component[];
  readonly wires: readonly Segment[];
  readonly grounds: readonly Point[];
  readonly labels: readonly Label[];
  readonly probes: readonly Probe[];
  readonly run: RunSettings;
}

/** Reads a design from an answer of the backend. */
export class DesignReader {
  /** A drawing with nothing on it, with the settings of a new project. */
  public static empty(): Design {
    return {
      format: "volterine-design",
      version: 2,
      components: [],
      wires: [],
      grounds: [],
      labels: [],
      probes: [],
      run: {
        analysis: "op",
        temperature: TEMPERATURE,
        transient: { stop: "1m" },
        ac: { from: "10", to: "10M", per_decade: "10" },
        dc: { sweep: "", from: "0", to: "5", step: "0.1" },
      },
    };
  }

  /** The design in `json`. */
  public static read(json: Json): Design {
    return {
      format: json.field("format").text(),
      version: json.field("version").number(),
      components: json.field("components").list((each) => DesignReader.component(each)),
      wires: json.field("wires").list((each) => DesignReader.segment(each)),
      grounds: json.field("grounds").list((each) => DesignReader.point(each)),
      labels: json.field("labels").list((each) => ({
        name: each.field("name").text(),
        at: DesignReader.point(each.field("at")),
      })),
      probes: json.field("probes").list((each) => DesignReader.probe(each)),
      run: DesignReader.run(json.field("run")),
    };
  }

  /** A point. */
  public static point(json: Json): Point {
    const [x, y] = json.list((each) => each.number());
    return [x ?? 0, y ?? 0];
  }

  /** A wire. */
  private static segment(json: Json): Segment {
    const [x1, y1, x2, y2] = json.list((each) => each.number());
    return [x1 ?? 0, y1 ?? 0, x2 ?? 0, y2 ?? 0];
  }

  /** A component. */
  private static component(json: Json): Component {
    const waveform = json.field("waveform").optional((each) => ({
      model: each.field("model").text(),
      params: DesignReader.params(each.field("params")),
    }));
    const name = json.field("name").text();
    return {
      id: json.field("id").text(),
      name,
      part: json.field("part").text(),
      model: json.field("model").text(),
      at: DesignReader.point(json.field("at")),
      turn: json.field("turn").number(),
      mirror: json.field("mirror").boolean(),
      params: DesignReader.params(json.field("params")),
      ...(waveform === undefined ? {} : { waveform }),
    };
  }

  /** Params; none when the field is missing. */
  private static params(json: Json): Params {
    return json.optional((each) => each.record((value) => value.text())) ?? {};
  }

  /** A probe. */
  private static probe(json: Json): Probe {
    const terminal = json.field("terminal").optional((each) => each.text());
    const at = json.field("at").optional((each) => DesignReader.point(each));
    const name = json.field("name").text();
    return {
      id: json.field("id").text(),
      name,
      measures: json.field("measures").choice(["voltage", "current"]),
      ...(terminal === undefined ? {} : { terminal }),
      ...(at === undefined ? {} : { at }),
    };
  }

  /** The fields of the forms, by analysis. */
  private static fields(json: Json): NonNullable<RunSettings["fields"]> {
    const read = json.record((form) => form.record((value) => value.text()));
    const known = ANALYSES.flatMap((analysis) => {
      const form = read[analysis];
      return form === undefined ? [] : [[analysis, form] as const];
    });
    return Object.fromEntries(known);
  }

  /** The run settings. */
  private static run(json: Json): RunSettings {
    const texts = (field: Json, name: string): string => field.field(name).text();
    const transient = json.field("transient");
    const ac = json.field("ac");
    const dc = json.field("dc");
    const record = json.field("record").optional((value) => value.choice(RECORDS));
    const ticked = json.field("ticked").optional((value) => value.list((each) => each.choice(ANALYSES)));
    const fields = json.field("fields").optional((value) => DesignReader.fields(value));
    const max_step = transient.field("max_step").optional((value) => value.text());
    const fast = transient.field("fast").optional((value) => value.boolean());
    const fast_step = transient.field("fast_step").optional((value) => value.text());
    const endless = transient.field("endless").optional((value) => value.boolean());
    const keep = transient.field("keep").optional((value) => value.text());
    return {
      ...(record === undefined ? {} : { record }),
      ...(ticked === undefined ? {} : { ticked }),
      ...(fields === undefined ? {} : { fields }),
      analysis: json.field("analysis").choice(ANALYSES),
      temperature: texts(json, "temperature"),
      transient: {
        stop: texts(transient, "stop"),
        ...(max_step === undefined ? {} : { max_step }),
        ...(fast === undefined ? {} : { fast }),
        ...(fast_step === undefined ? {} : { fast_step }),
        ...(endless === undefined ? {} : { endless }),
        ...(keep === undefined ? {} : { keep }),
      },
      ac: { from: texts(ac, "from"), to: texts(ac, "to"), per_decade: texts(ac, "per_decade") },
      dc: { sweep: texts(dc, "sweep"), from: texts(dc, "from"), to: texts(dc, "to"), step: texts(dc, "step") },
    };
  }
}
