import { X } from "lucide-react";

import { useStudio } from "../hooks/useStudio";
import type { Reachable } from "../model/Reachable";
import { TypeSign } from "./TypeSign";

/** Says that the palette shows only what the wire in hand can end on, with the way out of it. */
export function Joinable(props: { wire: Reachable }) {
  const studio = useStudio();
  const type = props.wire.side?.type;
  return (
    <p className="joins">
      <TypeSign type={type} sign={undefined} />
      {`Parts for this ${type?.title.toLowerCase() ?? ""} wire`}
      <button
        className="icon"
        type="button"
        aria-label="Drop the wire"
        title="Drop the wire (Esc)"
        onPointerDown={(event) => {
          event.preventDefault();
        }}
        onClick={() => {
          studio.pointing.cancel();
        }}
      >
        <X size={14} />
      </button>
    </p>
  );
}
