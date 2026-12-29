import { useState } from "react";

import { ParamGrid } from "../model/ParamGrid";
import type { Held } from "../model/TableEntry";

/** One cell of a grid: hands over what is typed on Enter or on leaving, and a block of cells as it is pasted. */
export function GridCell(props: {
  label: string;
  value: string;
  fault: string | undefined;
  /** What was entered here and is not taken. */
  held: Held | undefined;
  enter: (text: string, typed: boolean) => void;
  forget: () => void;
}) {
  const [typed, setTyped] = useState<string>();
  const { held } = props;
  const value = props.value === ParamGrid.EMPTY ? "" : props.value;
  const shown = held?.typed ?? value;
  const fault = held === undefined ? props.fault : (held.said ?? "may be read in more than one way: choose below");
  const hand = () => {
    if (typed !== undefined && typed !== shown) {
      if (typed.trim() === "" || typed === value) {
        props.forget();
      } else {
        props.enter(typed, true);
      }
    }
    setTyped(undefined);
  };
  return (
    <td>
      <input
        aria-label={props.label}
        aria-invalid={fault !== undefined}
        title={fault}
        className={fault === undefined ? "" : "bad"}
        spellCheck={false}
        value={typed ?? shown}
        onChange={(event) => {
          setTyped(event.target.value);
        }}
        onPaste={(event) => {
          const text = event.clipboardData.getData("text");
          if (ParamGrid.isBlock(text)) {
            event.preventDefault();
            setTyped(undefined);
            props.enter(text, false);
          }
        }}
        onBlur={hand}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.currentTarget.blur();
          }
        }}
      />
    </td>
  );
}
