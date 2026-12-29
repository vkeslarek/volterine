import type { LucideIcon } from "lucide-react";
import { useState } from "react";

import { useStudio } from "../../hooks/useStudio";
import { Board, type Card } from "../../model/Board";

/** The steps of the arrows, in columns and rows. */
const ARROWS: Readonly<Partial<Record<string, readonly [number, number]>>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** A handle of a plot, dragged or worked with the arrows: it moves the plot or, with `sizing`, sizes it. */
export function CardHandle(props: { card: Card; sizing: boolean; icon: LucideIcon }) {
  const studio = useStudio();
  const [from, setFrom] = useState<readonly [number, number] | undefined>(undefined);
  const { card, sizing } = props;
  const Icon = props.icon;
  const name = sizing ? "Size of the plot" : "Move the plot";
  const put = (moved: (place: Card["place"]) => Card["place"]) => {
    studio.results.arrange((board) => Board.placed(board, card.id, moved(card.place)));
  };
  return (
    <button
      type="button"
      className={sizing ? "tool card-size" : "tool card-move"}
      aria-label={name}
      title={name}
      onKeyDown={(event) => {
        const step = ARROWS[event.key];
        if (step === undefined) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        const [across, down] = step;
        put((place) =>
          sizing
            ? { ...place, width: place.width + across, height: place.height + down }
            : { ...place, column: place.column + across, row: place.row + down },
        );
      }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        setFrom([event.clientX, event.clientY]);
      }}
      onPointerUp={(event) => {
        const shown = event.currentTarget.closest(".card")?.getBoundingClientRect();
        if (from !== undefined && shown !== undefined) {
          const by = [event.clientX - from[0], event.clientY - from[1]] as const;
          put((place) => Board.dragged(place, by, shown, sizing));
        }
        setFrom(undefined);
      }}
    >
      <Icon size={14} />
    </button>
  );
}
