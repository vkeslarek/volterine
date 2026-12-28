import { CircuitBoard, Folder, FolderUp } from "lucide-react";

import type { Folders } from "../model/Answers";

/** The folders of one folder, for choosing where a project is. */
export function FolderList(props: { folders: Folders; enter: (path: string) => void; pick: (path: string) => void }) {
  const { folders, enter, pick } = props;
  const inside = (name: string) => `${folders.directory.replace(/\/$/, "")}/${name}`;
  return (
    <ul className="folders">
      {folders.parent === undefined ? null : (
        <li>
          <button
            type="button"
            onClick={() => {
              enter(folders.parent ?? "");
            }}
          >
            <FolderUp size={14} /> ..
          </button>
        </li>
      )}
      {folders.folders.map((folder) => (
        <li key={folder.name}>
          <button
            type="button"
            className={folder.project ? "project" : ""}
            onClick={() => {
              (folder.project ? pick : enter)(inside(folder.name));
            }}
          >
            {folder.project ? <CircuitBoard size={14} /> : <Folder size={14} />} {folder.name}
          </button>
        </li>
      ))}
    </ul>
  );
}
