import type { ReactNode } from "react";

import { DisclosureButton } from "./Disclosure";

/** A group of the palette, or a fold of groups, that opens and closes in place. */
export function PartGroup(props: {
  name: string;
  open: boolean;
  toggle: () => void;
  /** Whether it holds groups and not parts. */
  folding?: boolean;
  children: ReactNode;
}) {
  return (
    <section>
      <DisclosureButton open={props.open} onClick={props.toggle}>
        {props.name}
      </DisclosureButton>
      {props.open ? <div className={props.folding === true ? "folded" : "parts"}>{props.children}</div> : null}
    </section>
  );
}
