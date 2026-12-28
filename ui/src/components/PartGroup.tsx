import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";

/** A group of the palette that opens and closes; `forced` keeps it open during a search. */
export function PartGroup(props: { name: string; initially: boolean; forced: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(props.initially);
  const shown = props.forced || open;
  return (
    <section>
      <button
        type="button"
        className="group"
        aria-expanded={shown}
        onClick={() => {
          setOpen(!shown);
        }}
      >
        <ChevronRight size={13} />
        {props.name}
      </button>
      {shown ? <div className="parts">{props.children}</div> : null}
    </section>
  );
}
