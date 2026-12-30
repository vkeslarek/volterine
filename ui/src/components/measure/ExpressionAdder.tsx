import { Plus } from "lucide-react";
import { useState } from "react";

import { useFunctions, useTarget } from "../../hooks/useComputed";
import { useDismiss } from "../../hooks/useDismiss";
import { useOpening } from "../../hooks/useOpening";
import { Curves } from "../../model/Curve";
import { Plot } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import { ExpressionField } from "./ExpressionField";
import { useChange } from "../../hooks/useCard";

/** A button that opens the field of a curve computed from others. */
export function ExpressionAdder(props: { summary: ResultSummary }) {
  const change = useChange();
  const [open, setOpen] = useState(false);
  const functions = useFunctions();
  const target = useTarget(props.summary);
  const { panel, style } = useOpening(open);
  const held = useDismiss<HTMLDivElement>(open, () => {
    setOpen(false);
  });
  return (
    <div className="curve-adder" ref={held}>
      <button
        type="button"
        className="tool"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <Plus size={12} />
        Expression
      </button>
      {open ? (
        <div className="popover" ref={panel} style={style}>
          <ExpressionField
            label="Expression"
            wanted="curve"
            functions={functions}
            target={target}
            accept={(text) => {
              change((current) => Plot.added(current, Curves.computed(text)));
              setOpen(false);
            }}
            close={() => {
              setOpen(false);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
