import { useStudio, useView } from "../hooks/useStudio";
import type { Issue } from "../model/Answers";
import { FaultRow } from "./FaultRow";

/** One fault of the drawing, and the part that would mend it when there is one. */
export function Problem(props: { issue: Issue }) {
  const studio = useStudio();
  const { issue } = props;
  const { offer, element } = issue;
  const title = useView((state) => (offer === undefined ? undefined : state.catalog?.part(offer.part)?.title));
  return (
    <FaultRow
      words={issue.message}
      names={issue.parts}
      show={(name) => {
        studio.editing.show([name]);
      }}
      place={
        element === undefined
          ? undefined
          : () => {
              studio.editing.reveal(element);
            }
      }
    >
      {offer === undefined || title === undefined ? null : (
        <button
          type="button"
          className="offer"
          aria-label={`Place ${title} on ${offer.terminal}`}
          onClick={() => {
            studio.editing.accept(offer);
          }}
        >
          Place {title}
        </button>
      )}
    </FaultRow>
  );
}
