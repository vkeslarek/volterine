import type { ReactNode } from "react";

/** A row of the panel of a scope: what it sets, and its controls. */
export function ScopeLine(props: { label: string; className?: string; children?: ReactNode }) {
  return (
    <div className={props.className === undefined ? "scope-line" : `scope-line ${props.className}`}>
      <span className="scope-label">{props.label}</span>
      <div className="scope-row">{props.children}</div>
    </div>
  );
}
