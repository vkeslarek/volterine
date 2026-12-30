import { useBoardView } from "../../hooks/useBoardView";
import { useView } from "../../hooks/useStudio";
import { Board } from "../../model/Board";
import { Fronts } from "../../model/Fronts";
import { Results } from "../../model/Results";
import type { Drawn } from "../../model/State";
import { PlotCard } from "./PlotCard";

/** The plots on twelve columns: under the sheet those of the analysis in view, over the whole window all of them. */
export function BoardGrid(props: { tab: Drawn }) {
  const full = useView((state) => state.results.full);
  const { tab } = props;
  const { board, shown } = tab.results;
  const cards = Board.landing(board, full ? undefined : shown);
  const view = useBoardView(board);
  const current = Results.plot(tab)?.id;
  // A plot alone takes what room there is; several keep a height that reads, and the board scrolls.
  const least = cards.length > 1 ? "40px" : "0px";
  return (
    <div
      {...view}
      className="board"
      aria-label="Board of plots"
      role="group"
      style={{ gridTemplateRows: `repeat(${String(Board.rows(cards))}, minmax(${least}, 1fr))` }}
    >
      {cards.map((card) => (
        <PlotCard
          key={card.id}
          card={card}
          summary={Fronts.of(tab.results, card.analysis)}
          directory={tab.directory}
          chosen={cards.length > 1 && card.id === current}
          lifted={card.id === board.preview?.id}
        />
      ))}
    </div>
  );
}
