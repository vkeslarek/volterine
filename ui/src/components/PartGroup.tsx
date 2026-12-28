import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

/** A group of the palette, or a fold of groups, that opens and closes in place. */
export function PartGroup(props: {
  name: string;
  open: boolean;
  toggle: () => void;
  /** Whether it holds groups and not parts. */
  folding?: boolean;
  children: ReactNode;
}) {
  return (
    <section>
      <button type="button" className="group" aria-expanded={props.open} onClick={props.toggle}>
        <ChevronRight size={13} />
        {props.name}
      </button>
      {props.open ? <div className={props.folding === true ? "folded" : "parts"}>{props.children}</div> : null}
    </section>
  );
}
