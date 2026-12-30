import type { LucideIcon } from "lucide-react";
import { useState } from "react";

import { useStudio } from "../../hooks/useStudio";
import { Board, type Card } from "../../model/Board";

/** A drag under way: where it began, and the plot as it stood then. */
interface Drag {
  readonly from: readonly [number, number];
  readonly place: Card["place"];
  readonly shown: { readonly width: number; readonly height: number };
}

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
  const [drag, setDrag] = useState<Drag | undefined>(undefined);
  const { card, sizing } = props;
  const Icon = props.icon;
  const name = sizing ? "Size of the plot" : "Move the plot";
  return (
    <button
      type="button"
      className={sizing ? "tool card-size icon" : "tool card-move icon"}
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
        studio.results.arrange((board) => {
          const { place } = card;
          const sized = { ...place, width: place.width + across, height: place.height + down };
          return sizing ? Board.placed(board, card.id, sized) : Board.nudged(board, card.id, step);
        });
      }}
      onPointerDown={(event) => {
        const shown = event.currentTarget.closest(".card")?.getBoundingClientRect();
        if (event.button === 0 && shown !== undefined) {
          event.currentTarget.setPointerCapture(event.pointerId);
          const { width, height } = shown;
          setDrag({ from: [event.clientX, event.clientY], place: card.place, shown: { width, height } });
        }
      }}
      onPointerMove={(event) => {
        if (drag !== undefined) {
          const by = [event.clientX - drag.from[0], event.clientY - drag.from[1]] as const;
          const place = Board.dragged(drag.place, by, drag.shown, sizing);
          studio.results.arrange((board) => ({ ...board, preview: sizing ? undefined : { id: card.id, place } }));
        }
      }}
      onPointerUp={(event) => {
        if (drag !== undefined) {
          const by = [event.clientX - drag.from[0], event.clientY - drag.from[1]] as const;
          const place = Board.dragged(drag.place, by, drag.shown, sizing);
          studio.results.arrange((board) => {
            const left = { ...board, preview: undefined };
            return sizing ? Board.placed(left, card.id, place) : Board.moved(left, card.id, place);
          });
        }
        setDrag(undefined);
      }}
      onPointerCancel={() => {
        studio.results.arrange((board) => ({ ...board, preview: undefined }));
        setDrag(undefined);
      }}
    >
      <Icon size={14} />
    </button>
  );
}
