import { Plus } from "lucide-react";
import { useState } from "react";

import { useFunctions, useTarget } from "../../hooks/useComputed";
import { useStudio } from "../../hooks/useStudio";
import { Curves } from "../../model/Curve";
import { Plot } from "../../model/Plot";
import type { ResultSummary } from "../../model/ResultAnswers";
import { ExpressionField } from "./ExpressionField";

/** A button that opens the field of a curve computed from others. */
export function ExpressionAdder(props: { summary: ResultSummary }) {
  const studio = useStudio();
  const [open, setOpen] = useState(false);
  const functions = useFunctions();
  const target = useTarget(props.summary);
  return (
    <div className="curve-adder">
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
        <ExpressionField
          label="Expression"
          wanted="curve"
          functions={functions}
          target={target}
          accept={(text) => {
            studio.results.change((current) => Plot.added(current, Curves.computed(text)));
            setOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
