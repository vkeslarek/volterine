import { useDerived } from "../../hooks/useComputed";
import { useStudio } from "../../hooks/useStudio";
import { Board, type Card } from "../../model/Board";
import { Curves } from "../../model/Curve";
import type { ResultSummary } from "../../model/ResultAnswers";
import { ANALYSIS_TITLES } from "../../model/RunWords";
import { PlotView } from "./PlotView";
import { ReflectionChart } from "./ReflectionChart";
import { ScopeView } from "./ScopeView";
import { StatisticsView } from "./StatisticsView";
import { TableView } from "./TableView";

/** What a plot of the board draws of the result of its analysis; its curves by name where there is no result. */
export function CardBody(props: { card: Card; summary: ResultSummary | undefined; directory: string }) {
  const studio = useStudio();
  const { card, summary, directory } = props;
  const derived = useDerived(summary, card);
  if (summary === undefined || summary.gone !== undefined) {
    return (
      <p className="hint statistics-said">
        No result of the {ANALYSIS_TITLES[card.analysis]} analysis: run it.
        {card.curves.map((curve) => (
          <span key={Curves.key(curve)} className="kept-curve">
            {curve.called}
          </span>
        ))}
      </p>
    );
  }
  const read = derived.summary ?? summary;
  if (card.kind === "reflection") {
    return (
      <ReflectionChart
        key={summary.run}
        summary={summary}
        kind={card.chart}
        choose={(chart) => {
          studio.results.arrange((board) => Board.changed(board, card.id, (old) => ({ ...old, chart })));
        }}
      />
    );
  }
  if (card.kind === "scope") {
    return <ScopeView summary={read} card={card} directory={directory} />;
  }
  if (card.kind !== "curves") {
    return <StatisticsView summary={read} card={card} lacking={derived.lacking} />;
  }
  return card.table ? (
    <TableView key={summary.run} summary={read} plot={card} directory={directory} />
  ) : (
    <PlotView
      key={`${directory} ${summary.analysis}`}
      summary={read}
      plot={card}
      directory={directory}
      lacking={derived.lacking}
    />
  );
}
