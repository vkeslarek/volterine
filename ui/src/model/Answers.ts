/** The answers of the commands, typed and read. */

import { DesignReader, type Design, type Params } from "./Design";
import type { Point } from "./Geometry";
import type { Json } from "./Json";
import { ANALYSES, type Analysis } from "./Design";
import { RESULT_ANALYSES, type ResultAnalysis } from "./ResultAnswers";

/** One fault, and where it is shown. */
export interface Issue {
  readonly message: string;
  readonly element: string | undefined;
  readonly at: Point | undefined;
  /** The components a failed run names, and the places of its wires in the drawing that ran. */
  readonly parts: readonly string[];
  readonly wires: readonly number[];
  /** What the simulator itself said, when the message puts it in other words. */
  readonly detail: string | undefined;
  /** A part that would mend the fault. */
  readonly offer: Offer | undefined;
  /** The field of the setup of a run that mends the fault. */
  readonly setting?: { readonly analysis: Analysis; readonly field: string } | undefined;
}

/** A part a fault offers: placed, its output joins the terminal. */
export interface Offer {
  readonly part: string;
  readonly terminal: string;
  /** What it is placed with so that it fits the terminal. */
  readonly params?: Params | undefined;
}

/** A project on disk with its design. */
export interface Project {
  readonly directory: string;
  readonly design: Design;
}

/** Where a job is. */
export const JOB_STATES = ["running", "paused", "done", "failed", "cancelled"] as const;

/** What is known of a job. */
export interface JobStatus {
  readonly state: (typeof JOB_STATES)[number];
  readonly stage: string;
  readonly elapsed: number;
  readonly share: number | undefined;
  /** The time a paused transient holds at, in seconds. */
  readonly pausedAt?: number | undefined;
  /** The simulated seconds a transient goes in a second, as last told. */
  readonly reached?: number | undefined;
  readonly issues: readonly Issue[];
}

/** A drawing that was changed and not saved, and when it was kept, in milliseconds since 1970. */
export interface Recovered {
  readonly design: Design;
  readonly at: number;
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

  /** The copy of a project just opened, when there is one that was not saved. */
  public static recovered(json: Json): Recovered | undefined {
    return json.field("recovery").optional((found) => ({
      design: DesignReader.read(found.field("design")),
      at: found.field("at").number(),
    }));
  }

  /** A list of faults. */
  public static problems(json: Json): Issue[] {
    return json.list((each) => Answers.issue(each));
  }

  /** The faults of a save. */
  public static issues(json: Json): Issue[] {
    return json.field("issues").list((each) => Answers.issue(each));
  }

  /** What stood in the way of a save. */
  public static inTheWay(json: Json): Issue[] {
    return json.field("inTheWay").list((each) => Answers.issue(each));
  }

  /** A job just started: its number, and the analysis it runs when it is a run. */
  public static job(json: Json): {
    readonly job: number | undefined;
    readonly analysis: ResultAnalysis | undefined;
    /** The result there is that the run would make, so that none was made. */
    readonly same: string | undefined;
  } {
    const analysis = json.field("analysis").optional((name) => name.choice(RESULT_ANALYSES));
    const job = json.field("job").optional((number) => number.number());
    return { job, analysis, same: json.field("same").optional((run) => run.text()) };
  }

  /** Where a job is. */
  public static status(json: Json): JobStatus {
    return {
      state: json.field("state").choice(JOB_STATES),
      stage: json.field("stage").text(),
      elapsed: json.field("elapsed").number(),
      share: json.field("share").optional((share) => share.number()),
      pausedAt: json.field("paused_at").optional((at) => at.number()),
      reached: json.field("reached").optional((reached) => reached.number()),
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
      parts: json.field("parts").optional((parts) => parts.list((part) => part.text())) ?? [],
      wires: json.field("wires").optional((wires) => wires.list((wire) => wire.number())) ?? [],
      detail: json.field("detail").optional((detail) => detail.text()),
      setting: json.field("setting").optional((setting) => ({
        analysis: setting.field("analysis").choice(ANALYSES),
        field: setting.field("field").text(),
      })),
      offer: json.field("offer").optional((offer) => ({
        part: offer.field("part").text(),
        terminal: offer.field("terminal").text(),
        params: offer.field("params").optional((params) => params.record((each) => each.text())),
      })),
    };
  }
}
