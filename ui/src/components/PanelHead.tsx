import type { ReactNode } from "react";

/** The top of the panel at the right, which stays while what is under it scrolls: what is being edited. */
export function PanelHead(props: { kind?: string; children?: ReactNode }) {
  return (
    <header className="panel-head">
      <h2>Properties</h2>
      {props.kind === undefined ? null : <p className="kind">{props.kind}</p>}
      {props.children}
    </header>
  );
}
