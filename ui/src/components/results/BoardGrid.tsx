import { useView } from "../../hooks/useStudio";
import { Board } from "../../model/Board";
import { Results } from "../../model/Results";
import type { Tab } from "../../model/State";
import { PlotCard } from "./PlotCard";

/** The plots on twelve columns: under the sheet those of the analysis in view, over the whole window all of them. */
export function BoardGrid(props: { tab: Tab }) {
  const full = useView((state) => state.results.full);
  const { tab } = props;
  const { board, list, shown } = tab.results;
  const cards = Board.shown(board.cards, full ? undefined : shown);
  const current = Results.plot(tab)?.id;
  // A plot alone takes what room there is; several keep a height that reads, and the board scrolls.
  const least = cards.length > 1 ? "40px" : "0px";
  return (
    <div
      className="board"
      aria-label="Board of plots"
      role="group"
      style={{ gridTemplateRows: `repeat(${String(Board.rows(cards))}, minmax(${least}, 1fr))` }}
    >
      {cards.map((card) => (
        <PlotCard
          key={card.id}
          card={card}
          summary={list.find((each) => each.analysis === card.analysis)}
          directory={tab.directory}
          chosen={cards.length > 1 && card.id === current}
        />
      ))}
    </div>
  );
}
