import { MoveDiagonal2 } from "lucide-react";

import { CardContext } from "../../hooks/useCard";
import { useStudio } from "../../hooks/useStudio";
import { Board, CARRIED, type Card } from "../../model/Board";
import type { ResultSummary } from "../../model/ResultAnswers";
import { ANALYSIS_TITLES } from "../../model/RunWords";
import { CardBody } from "./CardBody";
import { CardHandle } from "./CardHandle";
import { CardHead } from "./CardHead";

/** One plot of the board in its place. A curve dragged from another plot's legend can be let go on it. */
export function PlotCard(props: {
  card: Card;
  summary: ResultSummary | undefined;
  directory: string;
  chosen: boolean;
  lifted: boolean;
}) {
  const studio = useStudio();
  const { card, chosen } = props;
  const { column, row, width, height } = card.place;
  return (
    <CardContext.Provider value={card.id}>
      <section
        className={`card${chosen ? " chosen" : ""}${props.lifted ? " lifted" : ""}`}
        data-card={card.id}
        aria-label={card.title === "" ? `${ANALYSIS_TITLES[card.analysis]} plot` : card.title}
        style={{
          gridColumn: `${String(column + 1)} / span ${String(width)}`,
          gridRow: `${String(row + 1)} / span ${String(height)}`,
        }}
        onPointerDownCapture={() => {
          studio.results.select(card);
        }}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes(CARRIED)) {
            event.preventDefault();
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          const held = event.dataTransfer.getData(CARRIED);
          studio.results.refuse((board) => Board.unwelcome(board, held, card.id));
          studio.results.arrange((board) => Board.dropped(board, held, card.id));
        }}
      >
        <CardHead card={card} />
        <div className="card-body">
          <CardBody card={card} summary={props.summary} directory={props.directory} />
        </div>
        <CardHandle card={card} sizing icon={MoveDiagonal2} />
      </section>
    </CardContext.Provider>
  );
}
