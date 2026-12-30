import { Star } from "lucide-react";
import { useInSight } from "../hooks/useInSight";
import { useView } from "../hooks/useStudio";
import type { SymbolShape } from "../model/Catalog";
import { States } from "../model/State";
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
  /** Takes it in hand; `pressed` for a press of the pointer. */
  take: (pressed: boolean) => void;
  star?: Starring | undefined;
  /** What of it a search found, when the title does not show it. */
  why?: string | undefined;
  /** Whether Enter in the search takes it. */
  marked?: boolean;
  /** Whether the wire in hand reaches it through a converter. */
  through?: boolean;
}) {
  const { title, star } = props;
  const seen = useInSight(props.marked === true);
  // With no project open there is no sheet to take it to.
  const off = useView((state) => States.active(state) === undefined);
  const tooltip = props.help === undefined ? title : `${title}. ${props.help}`;
  return (
    <div ref={seen} className={props.marked === true ? "entry marked" : "entry"}>
      <button
        type="button"
        className="part"
        aria-label={title}
        aria-pressed={props.active}
        disabled={off}
        title={tooltip}
        onPointerDown={() => {
          props.take(true);
        }}
        onKeyDown={(event) => {
          // The star is no stop of Tab: from the part, its own key stars it.
          if (event.key === "*" && star !== undefined) {
            event.preventDefault();
            star.toggle();
          }
        }}
        onClick={(event) => {
          // A click of the pointer has taken it on the press; this one comes from a key.
          if (event.detail === 0) {
            props.take(false);
          }
        }}
      >
        {props.shape === undefined ? null : <SymbolGlyph shape={props.shape} />}
        <span>{title}</span>
        {props.why === undefined ? null : <small>{props.why}</small>}
        {props.through === true ? (
          <em className="through" title="Through a converter">
            ⇄
          </em>
        ) : null}
      </button>
      {star === undefined ? null : (
        <button
          type="button"
          className="star icon"
          tabIndex={-1}
          aria-label={`Favourite ${title}`}
          aria-pressed={star.starred}
          title={star.starred ? "Take from the favourites (*)" : "Keep in the favourites (*)"}
          onClick={star.toggle}
        >
          <Star size={12} />
        </button>
      )}
    </div>
  );
}
