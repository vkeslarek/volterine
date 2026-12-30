import { useStudio, useView } from "../hooks/useStudio";
import type { Issue } from "../model/Answers";
import { Said } from "./Said";

/** One fault of the drawing, and the part that would mend it when there is one. */
export function Problem(props: { issue: Issue }) {
  const studio = useStudio();
  const { issue } = props;
  const { offer } = issue;
  const title = useView((state) => (offer === undefined ? undefined : state.catalog?.part(offer.part)?.title));
  return (
    <>
      <button
        type="button"
        className="item fault-item"
        onClick={() => {
          if (issue.element !== undefined) {
            studio.editing.reveal(issue.element);
          }
        }}
      >
        <Said words={issue.message} />
      </button>
      {offer === undefined || title === undefined ? null : (
        <button
          type="button"
          className="item offer"
          onClick={() => {
            studio.editing.accept(offer);
          }}
        >
          Place {title} on {offer.terminal}
        </button>
      )}
    </>
  );
}
