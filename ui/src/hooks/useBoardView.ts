/** How far down the board is scrolled: kept with it, and moved to a plot the person has just made. */

import { useCallback, useEffect, useRef, type UIEvent } from "react";

import type { BoardState } from "../model/Board";
import { Board } from "../model/Board";
import { useStudio } from "./useStudio";

/** What the element of `board` is given. */
export function useBoardView(board: BoardState) {
  const studio = useStudio();
  const ref = useRef<HTMLDivElement>(null);
  const known = useRef<ReadonlySet<number> | undefined>(undefined);
  const scroll = useRef(board.scroll);
  useEffect(() => {
    if (ref.current !== null) {
      ref.current.scrollTop = scroll.current;
    }
  }, []);
  useEffect(() => {
    const made = board.cards.find((card) => card.id === board.selected);
    if (made !== undefined && known.current !== undefined && !known.current.has(made.id)) {
      ref.current?.querySelector(`[data-card="${String(made.id)}"]`)?.scrollIntoView({ block: "nearest" });
    }
    known.current = new Set(board.cards.map((card) => card.id));
  }, [board.cards, board.selected]);
  const onScroll = useCallback(
    (event: UIEvent<HTMLDivElement>) => {
      const down = event.currentTarget.scrollTop;
      studio.results.arrange((old) => Board.scrolled(old, down));
    },
    [studio],
  );
  return { ref, onScroll };
}
