import { DeviceRows } from "../model/DeviceRows";
import type { ModelValue } from "../model/ResultAnswers";

/** How many are listed at once; a search narrows them. */
const SHOWN = 60;

/** Values a model reports, under a title when they have one. */
export function ModelList(props: { title?: string; values: readonly ModelValue[] }) {
  if (props.values.length === 0) {
    return null;
  }
  const more = props.values.length - SHOWN;
  return (
    <>
      {props.title === undefined ? null : <h4>{props.title}</h4>}
      <dl>
        {props.values.slice(0, SHOWN).map((value) => (
          <div key={value.name} title={value.about}>
            <dt>
              <code>{value.name}</code>
            </dt>
            <dd>{DeviceRows.number(value.value)}</dd>
          </div>
        ))}
      </dl>
      {more > 0 ? <p className="hint">{more} more: type to narrow.</p> : null}
    </>
  );
}
