import { Copy, GripVertical, Link, PenLine, Trash2, Unlink } from "lucide-react";

import { useStudio } from "../../hooks/useStudio";
import { Board, type Card } from "../../model/Board";
import { BarButton } from "../BarButton";
import { CardHandle } from "./CardHandle";

/** The name of a plot, with the handle that moves it and the buttons that copy, unlink and delete it. */
export function CardHead(props: { card: Card }) {
  const studio = useStudio();
  const { card } = props;
  return (
    <div className="card-head">
      <CardHandle card={card} sizing={false} icon={GripVertical} />
      <span className={card.title === "" ? "card-name unnamed" : "card-name"}>
        <PenLine size={12} />
        <input
          className="words"
          aria-label="Plot title"
          title="Name the plot"
          defaultValue={card.title}
          key={card.title}
          onBlur={(event) => {
            const title = event.target.value.trim();
            studio.results.arrange((board) => Board.titled(board, card.id, title));
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.currentTarget.blur();
            }
          }}
        />
      </span>
      <BarButton
        icon={card.linked ? Link : Unlink}
        hint={card.linked ? "Shares range and cursors: press to unlink" : "On its own: press to link"}
        on={card.linked}
        act={() => {
          studio.results.arrange((board) => Board.linked(board, card.id, !card.linked));
        }}
      />
      <BarButton
        icon={Copy}
        hint="Duplicate the plot"
        act={() => {
          studio.results.arrange((board) => Board.duplicated(board, card.id));
        }}
      />
      <BarButton
        icon={Trash2}
        hint="Delete the plot"
        act={() => {
          studio.results.arrange((board) => Board.removed(board, card.id));
        }}
      />
    </div>
  );
}
