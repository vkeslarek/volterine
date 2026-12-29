import { useView } from "../hooks/useStudio";
import { useValues } from "../hooks/useValues";
import type { Sheet } from "../model/Sheet";
import { ValueHover } from "../model/ValueHover";
import type { Viewport } from "../model/Viewport";

/** The values of what is under the pointer that have no place on the sheet, beside the pointer. */
export function ValueTip(props: { sheet: Sheet; viewport: Viewport }) {
  const written = useValues(props.sheet);
  const world = useView((state) =>
    state.gesture === undefined && state.tool.kind === "select" ? state.world : undefined,
  );
  const values = world === undefined ? [] : ValueHover.at(props.sheet, written, props.viewport, world);
  if (world === undefined || values.length === 0) {
    return null;
  }
  const [x, y] = props.viewport.screen(world);
  return (
    <div
      className={written.stale ? "value-tip stale" : "value-tip"}
      role="tooltip"
      style={{ left: x + 14, top: y + 14 }}
    >
      {values.map((value) => (
        <span key={value.key} className={value.measures}>
          {value.text}
        </span>
      ))}
    </div>
  );
}
