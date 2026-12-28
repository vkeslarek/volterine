import { useEffect, useState } from "react";

import { useStudio } from "../hooks/useStudio";
import { Answers, type Folders } from "../model/Answers";
import { FolderList } from "./FolderList";

/** A folder chooser: a path to type and, where the shell has no chooser of its own, a list to walk. */
export function FolderBrowser(props: { path: string; change: (path: string) => void; pick: (path: string) => void }) {
  const studio = useStudio();
  const [folders, setFolders] = useState<Folders>();
  const [asked, setAsked] = useState(props.path);
  const { chooseFolder } = studio.backend;
  useEffect(() => {
    if (chooseFolder !== undefined) {
      return;
    }
    void studio.projects.attempt(async () => {
      const answer = Answers.folders(await studio.backend.call("list_folders", { directory: asked }));
      setFolders(answer);
    });
  }, [studio, chooseFolder, asked]);
  const enter = (path: string) => {
    setAsked(path);
    props.change(path);
  };
  return (
    <>
      <div className="row">
        <input
          className="path-input"
          aria-label="Folder"
          spellCheck={false}
          value={props.path}
          placeholder={folders?.directory ?? "~"}
          onChange={(event) => {
            props.change(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              setAsked(props.path);
            }
          }}
        />
        {chooseFolder === undefined ? null : (
          <button
            type="button"
            onClick={() =>
              void chooseFolder("Choose a folder").then((chosen) => {
                if (chosen !== undefined) {
                  props.change(chosen);
                  // The system's chooser was the choice: nothing more is asked.
                  props.pick(chosen);
                }
              })
            }
          >
            Choose…
          </button>
        )}
      </div>
      {folders === undefined ? null : <FolderList folders={folders} enter={enter} pick={props.pick} />}
    </>
  );
}
