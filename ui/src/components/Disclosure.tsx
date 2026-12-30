import { ChevronRight } from "lucide-react";
import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from "react";

/** The one look of "open this": a chevron that turns, then the words. */
export function DisclosureButton(
  props: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "className" | "aria-expanded"> & { open: boolean },
) {
  const { open, children, ...button } = props;
  return (
    <button {...button} type="button" className="group disclosure" aria-expanded={open}>
      <ChevronRight size={14} />
      {children}
    </button>
  );
}

/** The same head over a `details`, in the engine's marker's place. */
export function DisclosureSummary(props: { onClick?: (event: MouseEvent) => void; children: ReactNode }) {
  return (
    <summary className="disclosure" onClick={props.onClick}>
      <ChevronRight size={14} />
      {props.children}
    </summary>
  );
}
