/** The row of the tabs of the results: their order, their names and what they hold on the disk. */

import type { ResultSummary } from "./ResultAnswers";
import { ANALYSIS_TITLES, RunWords } from "./RunWords";

/** The bytes past which closing the older results is offered. */
const MUCH = 2 * 1024 ** 3;

/** The steps of the size of a file. */
const SIZES = [
  { from: 1024 ** 3, unit: "GB" },
  { from: 1024 ** 2, unit: "MB" },
  { from: 1024, unit: "kB" },
] as const;

/** The row of tabs. */
export class ResultRow {
  /** The results of `list` as their tabs stand: in the order they were run. */
  public static ordered(list: readonly ResultSummary[]): ResultSummary[] {
    const run = (each: ResultSummary): string => each.run.padStart(32, "0");
    return [...list].sort((left, right) => run(left).localeCompare(run(right)));
  }

  /** What a tab is called: the name the person gave, or its analysis and the number of its run. */
  public static title(summary: ResultSummary): string {
    const counted = summary.number === undefined ? "" : ` ${String(summary.number)}`;
    return summary.name ?? `${ANALYSIS_TITLES[summary.analysis]}${counted}`;
  }

  /** What the pointer is told of a tab: when it was run, how long it is and what it takes on the disk. */
  public static about(summary: ResultSummary): string {
    const { time = 0, bytes } = summary;
    const when = time > 0 ? `Run ${new Date(time * 1000).toLocaleString()}` : undefined;
    const size = bytes === undefined ? undefined : ResultRow.size(bytes);
    const long = summary.gone === undefined ? RunWords.about(summary, false) : undefined;
    return [when, long, size].filter((each) => each !== undefined && each !== "").join(" · ");
  }

  /** `bytes` as they are said. */
  public static size(bytes: number): string {
    const step = SIZES.find((each) => bytes >= each.from) ?? { from: 1, unit: "B" };
    return `${String(Number((bytes / step.from).toPrecision(2)))} ${step.unit}`;
  }

  /** A title in two: what a narrow tab may cut, and the number at its end, which tells it from the next. */
  public static parted(title: string): readonly [string, string] {
    const number = /\d+$/.exec(title)?.[0] ?? "";
    return [title.slice(0, title.length - number.length), number];
  }

  /** Whether the results hold so much of the disk that closing the older ones is offered. */
  public static much(list: readonly ResultSummary[]): boolean {
    return list.reduce((sum, each) => sum + (each.bytes ?? 0), 0) > MUCH;
  }

  /** The runs of every result but the newest of each analysis. */
  public static older(list: readonly ResultSummary[]): string[] {
    const ordered = ResultRow.ordered(list);
    return ordered
      .filter((each, place) => ordered.slice(place + 1).some((other) => other.analysis === each.analysis))
      .map((each) => each.run);
  }

  /** The tab that comes to the front when those of `runs` go, `front` among them: at its right, else at its left. */
  public static neighbour(
    list: readonly ResultSummary[],
    runs: readonly string[],
    front: string | undefined,
  ): ResultSummary | undefined {
    const ordered = ResultRow.ordered(list);
    const at = ordered.findIndex((each) => each.run === front);
    if (at < 0 || !runs.includes(front ?? "")) {
      return undefined;
    }
    const stays = (each: ResultSummary) => !runs.includes(each.run);
    return ordered.slice(at + 1).find(stays) ?? ordered.slice(0, at).findLast(stays);
  }
}
