import { useStudio } from "../hooks/useStudio";
import { useAsked } from "../hooks/useAsked";
import { Modal } from "./Modal";

/** The versions of what Volterine is made of, and where new ones are. */
export function AboutDialog() {
  const studio = useStudio();
  const [about] = useAsked(() => studio.installation.about());
  return (
    <Modal
      title="About Volterine"
      close={() => {
        studio.store.set({ dialog: { kind: "none" }, notice: undefined });
      }}
    >
      <dl className="facts">
        {about?.lines.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {about === undefined ? null : (
        <p>
          New versions:{" "}
          <button
            type="button"
            className="link"
            onClick={() => void studio.projects.attempt(() => studio.installation.openReleases())}
          >
            {about.releases}
          </button>
        </p>
      )}
    </Modal>
  );
}
