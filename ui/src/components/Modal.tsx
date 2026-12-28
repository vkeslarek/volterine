import { X } from "lucide-react";
import type { ReactNode } from "react";

/** A dialog over the window. */
export function Modal(props: { title: string; wide?: boolean; close: () => void; children: ReactNode }) {
  return (
    <div className="backdrop">
      <div
        className={props.wide === true ? "modal wide" : "modal"}
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            props.close();
          }
        }}
      >
        <header>
          <h2>{props.title}</h2>
          <button type="button" className="tool" aria-label="Close dialog" onClick={props.close}>
            <X size={15} />
          </button>
        </header>
        {props.children}
      </div>
    </div>
  );
}
