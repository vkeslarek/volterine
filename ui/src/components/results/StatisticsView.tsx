import { Minus, Plus } from "lucide-react";

import { useStudio } from "../../hooks/useStudio";
import { useStatistics } from "../../hooks/useStatistics";
import { useSubjects } from "../../hooks/useSubjects";
import { Board, type Card } from "../../model/Board";
import { FastWords } from "../../model/FastWords";
import { Legend } from "../../model/Legend";
import { Quantity } from "../../model/Quantity";
import type { ResultSummary } from "../../model/ResultAnswers";
import { BarButton } from "../BarButton";
import { HistogramChart } from "./HistogramChart";
import { PlotLegend } from "./PlotLegend";
import { ScatterChart } from "./ScatterChart";

/** A histogram of one curve, or a scatter of one against another, over the run or between the cursors. */
export function StatisticsView(props: { summary: ResultSummary; card: Card; lacking: ReadonlyMap<string, string> }) {
  const studio = useStudio();
  const subjects = useSubjects();
  const { summary, card } = props;
  const entries = Legend.each(card.curves, summary.signals, subjects, props.lacking);
  const signals = entries.flatMap(({ signal }) => (signal === undefined ? [] : [signal]));
  const wanted = card.kind === "scatter" ? 2 : 1;
  const complete = signals.length === wanted;
  const { shown, old } = useStatistics(summary, card, complete ? signals.map((signal) => signal.column) : []);
  const between = card.a !== undefined && card.b !== undefined;
  const [first, second] = signals;
  const bins = (factor: number) => {
    studio.results.arrange((board) =>
      Board.changed(board, card.id, (old) => ({ ...old, bins: Board.bins(old.bins * factor) })),
    );
  };
  return (
    <div className={old ? "plot-column counting" : "plot-column"} aria-busy={old}>
      <div className="plot-head">
        <PlotLegend summary={summary} plot={card} lacking={props.lacking} values />
        <span className="hint">{between ? "between A and B" : "whole run"}</span>
        {summary.fast === undefined ? null : (
          <span className="hint" title={FastWords.from(summary.fast)}>
            {FastWords.badge(summary.fast)}
          </span>
        )}
        {card.kind === "histogram" ? (
          <>
            <BarButton
              icon={Minus}
              hint="Fewer bins"
              act={() => {
                bins(0.5);
              }}
            />
            <span className="mono">{`${String(card.bins)} bins`}</span>
            <BarButton
              icon={Plus}
              hint="More bins"
              act={() => {
                bins(2);
              }}
            />
          </>
        ) : null}
      </div>
      {complete ? null : (
        <p className="hint statistics-said">
          {card.kind === "scatter" ? "A scatter is of two curves." : "A histogram is of one curve."}
        </p>
      )}
      {shown?.kind === "reason" ? <p className="hint statistics-said">{shown.text}</p> : null}
      {shown?.kind === "histogram" && first !== undefined ? (
        <HistogramChart
          histogram={shown}
          colour={card.curves[0]?.colour ?? 0}
          low={Quantity.written(shown.low, first.unit)}
          high={Quantity.written(shown.high, first.unit)}
        />
      ) : null}
      {shown?.kind === "scatter" && first !== undefined && second !== undefined ? (
        <ScatterChart scatter={shown} colour={card.curves[1]?.colour ?? 0} units={[first.unit, second.unit]} />
      ) : null}
    </div>
  );
}
