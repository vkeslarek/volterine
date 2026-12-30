/** What a result of a fast run says of itself, and the words for it. */

import { Fast } from "./Fast";
import type { Json } from "./Json";
import { Quantity } from "./Quantity";

/** Piperine's counts of what a fast run did not check. */
export interface FastCounts {
  readonly untestedSteps: number;
  readonly steps: number;
  /** The share of the run's time the untested steps cover, from 0 to 1. */
  readonly untestedTime: number;
  readonly closePoints: number;
  readonly closest: number;
  /** Pulses shorter than the fast step; 0 does not say that the run is right. */
  readonly pulses: number;
  readonly firstPulse: { readonly time: number; readonly path: string } | undefined;
}

/** The mark of a fast result. */
export interface FastMark {
  /** The smallest detail, in seconds. */
  readonly step: number;
  /** Absent for a run that did not get to its end. */
  readonly report: FastCounts | undefined;
  /** The logic signals that kept a level for less than the detail, each with the shortest such time. */
  readonly shortLevels: readonly (readonly [string, number])[];
}

/** The words of a fast result. */
export class FastWords {
  /** The mark of an answer. */
  public static mark(json: Json): FastMark {
    return {
      step: json.field("step").number(),
      report: json.field("report").optional((report) => FastWords.counts(report)),
      shortLevels: json.field("short_levels").list((each) => {
        const parts = each.list((part) => part);
        return [parts[0]?.text() ?? "", parts[1]?.number() ?? 0] as const;
      }),
    };
  }

  /** The counts of an answer. */
  private static counts(json: Json): FastCounts {
    const number = (name: string) => json.field(name).number();
    return {
      untestedSteps: number("untested_steps"),
      steps: number("steps"),
      untestedTime: number("untested_time"),
      closePoints: number("close_points"),
      closest: number("closest"),
      pulses: number("pulses"),
      firstPulse: json.field("first_pulse").optional((pulse) => ({
        time: pulse.field("time").number(),
        path: pulse.field("path").text(),
      })),
    };
  }

  /** What the badge of a fast result reads. */
  public static badge({ step }: FastMark): string {
    return `Fast · ${Quantity.written(step, "s")}`;
  }

  /** What a number of a fast result says when pointed at. */
  public static from({ step }: FastMark): string {
    return `from a fast run, smallest detail ${Quantity.written(step, "s")}`;
  }

  /** `scale` as the title of the times of numbers taken out, which says that the run was fast. */
  public static scale(scale: string, mark: FastMark | undefined): string {
    return mark === undefined ? scale : `${scale} (fast run, smallest detail ${mark.step.toExponential()} s)`;
  }

  /** `value` as a number of the result `mark` is of is written: with `~` when the run was fast. */
  public static about(value: string, mark: FastMark | undefined): string {
    return mark === undefined || value === "—" ? value : `~${value}`;
  }

  /** The note of a plot magnified past the detail. */
  public static past({ step }: FastMark): string {
    return `Fast run: nothing shorter than ${Quantity.written(step, "s")} is drawn here.`;
  }

  /** The sentences of what a fast run did not check, then of what holds and what does not. */
  public static sentences({ step, report, shortLevels }: FastMark): string[] {
    const detail = Quantity.written(step, "s");
    const short = shortLevels.map(
      ([name, time]) =>
        `${name} stayed at one level for as little as ${Quantity.written(time, "s")}: a pulse shorter than the ` +
        "detail delivers the wrong energy.",
    );
    return [
      ...(report === undefined
        ? ["Piperine gave no report of this run: it did not get to its end."]
        : FastWords.counted(report, detail)),
      ...short,
      "What holds: every switching instant, duty and delay; averages of voltages a capacitor smooths; slow envelopes.",
      `What does not: ${Fast.loses(step)}`,
    ];
  }

  /** The sentences of Piperine's counts, `detail` being the smallest detail written. */
  private static counted(report: FastCounts, detail: string): string[] {
    const { untestedSteps, steps, untestedTime, closePoints, closest, pulses, firstPulse } = report;
    const share = `${String(Math.round(untestedTime * 100))} %`;
    const unchecked =
      `${String(untestedSteps)} of its ${String(steps)} steps, ${share} of its time, were taken without ` +
      "checking their error.";
    const first =
      firstPulse === undefined ? "" : `, first at ${Quantity.written(firstPulse.time, "s")} on ${firstPulse.path}`;
    const counted =
      pulses === 0
        ? "No pulse shorter than the fast step was counted, which does not say that the run is right."
        : `${String(pulses)} ${pulses === 1 ? "pulse" : "pulses"} shorter than the fast step${first}.`;
    const close =
      closePoints === 0
        ? []
        : [
            `${String(closePoints)} instants came closer together than ${detail}, the closest ` +
              `${Quantity.written(closest, "s")} apart: each such pair is drawn as one step.`,
          ];
    return [unchecked, counted, ...close];
  }
}
