import { useLayoutEffect, useRef, useState } from "react";

import { Said } from "./Said";

/** What a part is for, in three lines, and the rest when asked for. */
export function PartHelp(props: { words: string }) {
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  const text = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const shown = text.current;
    if (shown !== null && !open) {
      setCut(shown.scrollHeight > shown.clientHeight);
    }
  }, [open, props.words]);
  return (
    <div>
      <p ref={text} className={open ? "hint" : "hint clamped"}>
        <Said words={props.words} />
      </p>
      {cut ? (
        <button
          type="button"
          className="link"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
          }}
        >
          {open ? "Less" : "More"}
        </button>
      ) : null}
    </div>
  );
}
