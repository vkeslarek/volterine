import { X } from "lucide-react";
import type { ReactNode } from "react";

import { useView } from "../hooks/useStudio";
import { Said } from "./Said";

/** A dialog over the window. */
export function Modal(props: { title: string; wide?: boolean; close: () => void; children: ReactNode }) {
  // The status line is under the dialog's shade: what goes wrong is said here.
  const notice = useView((state) => state.notice);
  return (
    <div className="backdrop">
      <div
        className={props.wide === true ? "modal wide" : "modal"}
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            // The key closes the dialog and no more: the sheet under it does not hear it.
            event.preventDefault();
            event.stopPropagation();
            props.close();
          }
        }}
      >
        <header>
          <h2>{props.title}</h2>
          <button type="button" className="tool icon" aria-label="Close dialog" onClick={props.close}>
            <X size={15} />
          </button>
        </header>
        {notice === undefined ? null : (
          <p className="fault-item">
            <Said words={notice} />
          </p>
        )}
        {props.children}
      </div>
    </div>
  );
}
