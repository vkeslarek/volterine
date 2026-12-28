import { Star } from "lucide-react";
import type { SymbolShape } from "../model/Catalog";
import { SymbolGlyph } from "./SymbolGlyph";

/** The star of a part in the palette: whether it is kept at hand, and the change of it. */
export interface Starring {
  readonly starred: boolean;
  readonly toggle: () => void;
}

/** One part of the palette: taken by a press, so that it can be clicked or dragged, or by a key. */
export function PartEntry(props: {
  title: string;
  /** What its tooltip adds to the title. */
  help?: string | undefined;
  shape: SymbolShape | undefined;
  active: boolean;
  take: () => void;
  star?: Starring | undefined;
  /** What of it a search found, when the title does not show it. */
  why?: string | undefined;
  /** Whether Enter in the search takes it. */
  marked?: boolean;
}) {
  const { title, star } = props;
  const tooltip = props.help === undefined ? title : `${title}. ${props.help}`;
  return (
    <div className={props.marked === true ? "entry marked" : "entry"}>
      <button
        type="button"
        className="part"
        aria-label={title}
        aria-pressed={props.active}
        title={tooltip}
        onPointerDown={props.take}
        onClick={(event) => {
          // A click of the pointer has taken it on the press; this one comes from a key.
          if (event.detail === 0) {
            props.take();
          }
        }}
      >
        {props.shape === undefined ? null : <SymbolGlyph shape={props.shape} />}
        <span>{title}</span>
        {props.why === undefined ? null : <small>{props.why}</small>}
      </button>
      {star === undefined ? null : (
        <button
          type="button"
          className="star"
          aria-label={`Favourite ${title}`}
          aria-pressed={star.starred}
          title={star.starred ? "Take from the favourites" : "Keep in the favourites"}
          onClick={star.toggle}
        >
          <Star size={12} />
        </button>
      )}
    </div>
  );
}
