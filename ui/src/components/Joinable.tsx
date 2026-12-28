import type { Reachable } from "../model/Reachable";
import { TypeSign } from "./TypeSign";

/** Says that the palette shows only what the wire in hand can end on. */
export function Joinable(props: { wire: Reachable }) {
  const type = props.wire.side?.type;
  return (
    <p className="joins">
      <TypeSign type={type} sign={undefined} />
      {`Parts for this ${type?.title.toLowerCase() ?? ""} wire`}
    </p>
  );
}
