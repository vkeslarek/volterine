import { useState } from "react";

import { ParamGrid } from "../model/ParamGrid";

/** One cell of a grid: hands over what is typed on Enter or on leaving, and a block of cells as it is pasted. */
export function GridCell(props: {
  label: string;
  value: string;
  fault: string | undefined;
  paste: (text: string) => void;
}) {
  const [typed, setTyped] = useState<string>();
  const value = props.value === ParamGrid.EMPTY ? "" : props.value;
  const hand = () => {
    if (typed !== undefined && typed !== value && typed.trim() !== "") {
      props.paste(typed);
    }
    setTyped(undefined);
  };
  return (
    <td>
      <input
        aria-label={props.label}
        aria-invalid={props.fault !== undefined}
        title={props.fault}
        className={props.fault === undefined ? "" : "bad"}
        spellCheck={false}
        value={typed ?? value}
        onChange={(event) => {
          setTyped(event.target.value);
        }}
        onPaste={(event) => {
          const text = event.clipboardData.getData("text");
          if (ParamGrid.isBlock(text)) {
            event.preventDefault();
            setTyped(undefined);
            props.paste(text);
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
