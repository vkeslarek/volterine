/** The answers of the commands, typed and read. */

import { DesignReader, type Design } from "./Design";
import type { Point } from "./Geometry";
import { Json } from "./Json";

/** One fault, and where it is shown. */
export interface Issue {
  readonly message: string;
  readonly element: string | undefined;
  readonly at: Point | undefined;
}

/** A project on disk with its design. */
export interface Project {
  readonly directory: string;
  readonly design: Design;
}

/** One net of a drawing. */
export interface Net {
  readonly name: string;
  readonly terminals: readonly string[];
}

/** The faults and nets of a drawing. */
export interface Analyzed {
  readonly issues: readonly Issue[];
  readonly nets: readonly Net[];
}

/** The scale of a sweep. */
export interface Scale {
  readonly name: string;
  readonly unit: string;
  readonly logarithmic: boolean;
  readonly values: readonly number[];
}

/** One signal over the scale. */
export interface Trace {
  readonly name: string;
  readonly unit: string;
  readonly values: readonly (number | null)[];
  readonly degrees: readonly (number | null)[] | undefined;
}

/** One value of an operating point. */
export interface Reading {
  readonly name: string;
  readonly unit: string;
  readonly value: number | undefined;
}

/** What a run shows. */
export interface RunReport {
  readonly scale: Scale | undefined;
  readonly traces: readonly Trace[];
  readonly readings: readonly Reading[];
  readonly notes: readonly string[];
}

/** Where a job is. */
export const JOB_STATES = ["running", "done", "failed", "cancelled"] as const;

/** What is known of a job. */
export interface JobStatus {
  readonly state: (typeof JOB_STATES)[number];
  readonly stage: string;
  readonly elapsed: number;
  readonly share: number | undefined;
  readonly result: RunReport | undefined;
  readonly issues: readonly Issue[];
}

/** The folders of a folder. */
export interface Folders {
  readonly directory: string;
  readonly parent: string | undefined;
  readonly folders: readonly { readonly name: string; readonly project: boolean }[];
}

/** Readers of the answers. */
export class Answers {
  /** A project. */
  public static project(json: Json): Project {
    return { directory: json.field("directory").text(), design: DesignReader.read(json.field("design")) };
  }

  /** The faults of a save. */
  public static issues(json: Json): Issue[] {
    return json.field("issues").list((each) => Answers.issue(each));
  }

  /** The faults and nets. */
  public static analyzed(json: Json): Analyzed {
    return {
      issues: Answers.issues(json),
      nets: json.field("nets").list((net) => ({
        name: net.field("name").text(),
        terminals: net.field("terminals").list((terminal) => terminal.text()),
      })),
    };
  }

  /** The number of a job. */
  public static job(json: Json): number {
    return json.field("job").number();
  }

  /** Where a job is. */
  public static status(json: Json): JobStatus {
    return {
      state: json.field("state").choice(JOB_STATES),
      stage: json.field("stage").text(),
      elapsed: json.field("elapsed").number(),
      share: json.field("share").optional((share) => share.number()),
      result: json.field("result").optional((result) => Answers.report(result)),
      issues: Answers.issues(json),
    };
  }

  /** What to tell the user about the toolchain. */
  public static advice(json: Json): string[] {
    return json.field("advice").list((each) => each.text());
  }

  /** The folders of a folder. */
  public static folders(json: Json): Folders {
    return {
      directory: json.field("directory").text(),
      parent: json.field("parent").optional((parent) => parent.text()),
      folders: json.field("folders").list((folder) => ({
        name: folder.field("name").text(),
        project: folder.field("project").boolean(),
      })),
    };
  }

  /** A fault as a line: with the element it is on, when its message does not say it. */
  public static line(issue: Issue): string {
    const { element, message } = issue;
    return element === undefined || message.includes(element) ? message : `${element}: ${message}`;
  }

  /** One fault. */
  private static issue(json: Json): Issue {
    return {
      message: json.field("message").text(),
      element: json.field("element").optional((element) => element.text()),
      at: json.field("at").optional((at) => DesignReader.point(at)),
    };
  }

  /** The report of a run. */
  private static report(json: Json): RunReport {
    const numbers = (list: Json): (number | null)[] => list.list((each) => (each.isEmpty() ? null : each.number()));
    return {
      scale: json.field("scale").optional((scale) => ({
        name: scale.field("name").text(),
        unit: scale.field("unit").text(),
        logarithmic: scale.field("logarithmic").boolean(),
        values: scale.field("values").list((value) => value.number()),
      })),
      traces: json.field("traces").list((trace) => ({
        name: trace.field("name").text(),
        unit: trace.field("unit").text(),
        values: numbers(trace.field("values")),
        degrees: trace.field("degrees").optional(numbers),
      })),
      readings: json.field("readings").list((reading) => ({
        name: reading.field("name").text(),
        unit: reading.field("unit").text(),
        value: reading.field("value").optional((value) => value.number()),
      })),
      notes: json.field("notes").list((note) => note.text()),
    };
  }
}
