/** The label of a field: what it is, with the simulator's name small beside it when that differs. */
export function FieldLabel(props: { label: string; code?: string | undefined }) {
  return (
    <span>
      {props.label}
      {props.code === undefined ? null : <code>{props.code}</code>}
    </span>
  );
}
