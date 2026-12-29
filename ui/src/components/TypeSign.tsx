import { Ink } from "../model/Ink";
import type { WireType } from "../model/WireTypes";
import { TerminalGlyph } from "./TerminalGlyph";

/** The mark of a heading: the terminal of a type in its colour, or the character of a heading of its own. */
export function TypeSign(props: { type: WireType | undefined; sign: string | undefined }) {
  const { type, sign } = props;
  if (type === undefined) {
    return <span className="sign">{sign}</span>;
  }
  return (
    <svg className="sign" viewBox="-0.5 -0.5 1 1" style={Ink.wire(type)} aria-hidden="true">
      <TerminalGlyph at={[0, 0]} joined look={{ shape: type.terminal, type, pointing: 0 }} />
    </svg>
  );
}
