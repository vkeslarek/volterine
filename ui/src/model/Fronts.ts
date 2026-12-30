/** Which of the results of each analysis is the one in front: what the plots, the sheet and the meters read. */

import type { BoardState } from "./Board";
import type { ResultAnalysis, ResultSummary } from "./ResultAnswers";

/** The results in front. */
export class Fronts {
  /** The result of `analysis` in front among those of `list`, else the newest of them. */
  public static of(
    results: { readonly list: readonly ResultSummary[]; readonly board: BoardState },
    analysis: ResultAnalysis | undefined,
  ): ResultSummary | undefined {
    const of = results.list.filter((each) => each.analysis === analysis);
    const front = analysis === undefined ? undefined : results.board.front[analysis];
    return of.find((each) => each.number === front) ?? of.at(-1);
  }

  /** The newest result of each analysis of `list`, which holds them the oldest first. */
  public static newest(list: readonly ResultSummary[]): ResultSummary[] {
    return list.filter((each, at) => list[at + 1]?.analysis !== each.analysis);
  }
}
