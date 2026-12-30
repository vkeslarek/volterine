import type { LucideIcon } from "lucide-react";

/** A button of the top bar. */
export function BarButton(props: {
  icon: LucideIcon;
  act: () => void;
  label?: string;
  hint?: string;
  off?: boolean;
  on?: boolean;
  primary?: boolean;
}) {
  const Icon = props.icon;
  const title = [props.label, props.hint].filter(Boolean).join(" — ");
  return (
    <button
      type="button"
      className={`${props.primary === true ? "primary" : "tool"}${props.label === undefined ? " icon" : ""}`}
      title={title}
      aria-label={props.label ?? props.hint}
      aria-pressed={props.on}
      disabled={props.off}
      onClick={props.act}
    >
      <Icon size={15} />
      {props.label === undefined ? null : <span>{props.label}</span>}
    </button>
  );
}
