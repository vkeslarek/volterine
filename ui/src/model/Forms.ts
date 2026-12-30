/** The forms of the analyses of the catalog as the core fills them, and which analyses a run does. */

import { Answers, type Issue } from "./Answers";
import { ANALYSES, type Analysis, type RunSettings } from "./Design";
import type { Json } from "./Json";

/** What a field holds. */
export const FIELD_KINDS = ["number", "count", "source", "output", "params", "period"] as const;

/** One choice of a field. */
export interface Choice {
  readonly value: string;
  readonly title: string;
}

/** One field as the dialog shows it. */
export interface FormField {
  readonly id: string;
  readonly title: string;
  readonly unit: string;
  readonly kind: (typeof FIELD_KINDS)[number];
  readonly more: boolean;
  readonly optional: boolean;
  readonly value: string;
  readonly choices: readonly Choice[];
  /** What is wrong with what was typed in it. */
  readonly fault: string | undefined;
}

/** The form of one analysis of the drawing. */
export interface AnalysisForm {
  readonly analysis: Analysis;
  readonly title: string;
  readonly about: string;
  readonly fields: readonly FormField[];
  /** What stops the run. */
  readonly problems: readonly Issue[];
  readonly warnings: readonly string[];
  /** The ports it is measured between; none for an analysis without ports. */
  readonly ports: readonly string[];
}

/** The largest step a transient gets while the person sets none. */
export interface LargestStep {
  /** The time the run simulates, as it is said; empty without one. */
  readonly span: string;
  /** What the empty field shows: the step and where it comes from. */
  readonly shown: string;
  /** What the person has to know before the run. */
  readonly hint: string;
  /** Why the run is not started until a step is set. */
  readonly problem: string | undefined;
}

/** That no source has a small-signal size, and the sources that could be given one. */
export interface Stimulus {
  readonly message: string;
  readonly offers: readonly {
    readonly component: string;
    readonly param: string;
    readonly value: string;
    readonly title: string;
  }[];
}

/** Reading the forms and what is ticked. */
export class Forms {
  /** The answer of `analysis_forms`. */
  public static read(json: Json): AnalysisForm[] {
    return json.field("forms").list((each) => Forms.form(each));
  }

  /** The step of the answer of `analysis_forms`. */
  public static step(json: Json): LargestStep {
    const step = json.field("step");
    return {
      span: step.field("span").text(),
      shown: step.field("shown").text(),
      hint: step.field("hint").text(),
      problem: step.field("problem").optional((value) => value.text()),
    };
  }

  /** What the answer of `analysis_forms` says a small-signal analysis lacks. */
  public static stimulus(json: Json): Stimulus | undefined {
    return json.field("stimulus").optional((stimulus) => ({
      message: stimulus.field("message").text(),
      offers: stimulus.field("offers").list((offer) => ({
        component: offer.field("component").text(),
        param: offer.field("param").text(),
        value: offer.field("value").text(),
        title: offer.field("title").text(),
      })),
    }));
  }

  /** The problems of a form that no field of it says already. */
  public static under(form: AnalysisForm): readonly Issue[] {
    return form.problems.filter((problem) => form.fields.every((field) => field.fault !== problem.message));
  }

  /** Whether a fault is on a field kept under `More`, which then stands open. */
  public static hidden(form: AnalysisForm): boolean {
    return form.fields.some((field) => field.more && field.fault !== undefined);
  }

  /** The analyses a run does, in the order it does them: the ticked ones, else the one the dialog is on. */
  public static ticked(settings: RunSettings): Analysis[] {
    const chosen = settings.ticked ?? [];
    return chosen.length === 0 ? [settings.analysis] : ANALYSES.filter((analysis) => chosen.includes(analysis));
  }

  /** What is ticked after the box of `analysis` is pressed: at least one stays. */
  public static toggled(settings: RunSettings, analysis: Analysis): Analysis[] {
    const now = Forms.ticked(settings);
    const next = now.includes(analysis) ? now.filter((each) => each !== analysis) : [...now, analysis];
    return ANALYSES.filter((each) => next.includes(each));
  }

  /** The fields of the forms with `value` in the field `id` of `analysis`. */
  public static typed(
    settings: RunSettings,
    analysis: Analysis,
    id: string,
    value: string,
  ): NonNullable<RunSettings["fields"]> {
    return { ...settings.fields, [analysis]: { ...settings.fields?.[analysis], [id]: value } };
  }

  /** The values of a `params` field with `value` put in or taken out. */
  public static switched(chosen: string, value: string): string {
    const values = chosen.split(" ").filter((each) => each !== "");
    const next = values.includes(value) ? values.filter((each) => each !== value) : [...values, value];
    return next.join(" ");
  }

  /** One form. */
  private static form(json: Json): AnalysisForm {
    const texts = (name: string) => json.field(name).list((each) => each.text());
    return {
      analysis: json.field("analysis").choice(ANALYSES),
      title: json.field("title").text(),
      about: json.field("about").text(),
      fields: json.field("fields").list((each) => Forms.field(each)),
      problems: Answers.problems(json.field("problems")),
      warnings: texts("warnings"),
      ports: texts("ports"),
    };
  }

  /** One field. */
  private static field(json: Json): FormField {
    return {
      id: json.field("id").text(),
      title: json.field("title").text(),
      unit: json.field("unit").text(),
      kind: json.field("kind").choice(FIELD_KINDS),
      more: json.field("more").boolean(),
      optional: json.field("optional").boolean(),
      value: json.field("value").text(),
      choices: json.field("choices").list((choice) => ({
        value: choice.field("value").text(),
        title: choice.field("title").text(),
      })),
      fault: json.field("fault").optional((fault) => fault.text()),
    };
  }
}
