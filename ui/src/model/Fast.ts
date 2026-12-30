/** The fast mode of a transient: its choice, the columns of the plot it is made for and what the core says of it. */

import type { RunSettings } from "./Design";
import { Forms } from "./Forms";
import type { Json } from "./Json";
import type { PlotSight } from "./PlotHover";
import { Quantity } from "./Quantity";

/** The smallest detail a fast run of the drawing would get. */
export interface FastDetail {
  /** In seconds. */
  readonly step: number;
  /** The value and where it comes from. */
  readonly shown: string;
  /** The sources a fast run would get wrong. */
  readonly warnings: readonly string[];
  /** Why what is typed cannot be the detail. */
  readonly problem: string | undefined;
}

/** Steps a fast run needs for a period of an oscillation to keep its size. */
const STEPS_A_PERIOD = 20;

/** The fast mode. */
export class Fast {
  /** Whether a run of `settings` does a transient, which alone runs fast. */
  public static applies(settings: RunSettings): boolean {
    return Forms.ticked(settings).includes("transient");
  }

  /** Whether the transient of `settings` is fast. */
  public static chosen(settings: RunSettings): boolean {
    return settings.transient.fast === true;
  }

  /** The settings of the transient with the fast mode as `fast` says: a precise one says nothing of it. */
  public static set(settings: RunSettings, fast: boolean): RunSettings["transient"] {
    const { stop, max_step, fast_step } = settings.transient;
    return {
      stop,
      ...(max_step === undefined ? {} : { max_step }),
      ...(fast ? { fast } : {}),
      ...(fast_step === undefined ? {} : { fast_step }),
    };
  }

  /**
   * The device pixels across the widest curve plot of the transient among `sights`, at `ratio` of the screen; nothing
   * where none is laid out.
   */
  public static columns(sights: Iterable<PlotSight>, ratio: number): number | undefined {
    const widths = [...sights]
      .filter((sight) => sight.analysis === "transient")
      .flatMap((sight) => sight.frames.filter((frame) => frame.kind !== "track").map((frame) => frame.box.width));
    return widths.length === 0 ? undefined : Math.round(Math.max(...widths) * ratio);
  }

  /** The detail of the answer of `analysis_forms`; nothing for a drawing with no stop time. */
  public static detail(json: Json): FastDetail | undefined {
    return json.field("fast").optional((fast) => ({
      step: fast.field("step").number(),
      shown: fast.field("shown").text(),
      warnings: fast.field("warnings").list((each) => each.text()),
      problem: fast.field("problem").optional((value) => value.text()),
    }));
  }

  /** Whether a plot of `span` seconds over `pixels` is magnified past the detail `step`: a pixel is well under it. */
  public static magnified(step: number, span: number, pixels: number): boolean {
    // The detail of a whole run is one pixel written with two digits: that is not yet past it.
    return pixels > 0 && span / pixels < step / 2;
  }

  /** What a fast run still gets right. */
  public static readonly HOLDS: readonly string[] = [
    "every switching instant, duty and delay",
    "averages of voltages a capacitor smooths",
    "slow envelopes",
  ];

  /** What a fast run of detail `step` may get wrong. */
  public static mayBeOff(step: number): string[] {
    const period = Quantity.written(STEPS_A_PERIOD * step, "s");
    return [
      `ringing faster than ${period} a period is damped`,
      "edges are one step wide",
      "the mean or the RMS of what dies away between two switchings, as the current of an inductor at light load",
    ];
  }

  /** The sentence under the field of the smallest detail: the first of what may be off, and where the rest is. */
  public static loses(step: number): string {
    const [ringing = "", edges = ""] = Fast.mayBeOff(step);
    return `${ringing}; ${edges}; see the result's Fast mark for the rest.`;
  }
}
