import { useEffect, useState } from "react";

import type { FileRead } from "../model/TableFiles";
import { useStudio } from "./useStudio";

/** What the file a param names holds, read again when the value changes. */
export function useTableFile(model: string, param: string, value: string): FileRead | undefined {
  const studio = useStudio();
  const [read, setRead] = useState<{ value: string; found: FileRead }>();
  useEffect(() => {
    if (!value.startsWith("file:")) {
      return undefined;
    }
    let wanted = true;
    void studio.tables.read({ model, param }, value).then((found) => {
      if (wanted) {
        setRead({ value, found });
      }
    });
    return () => {
      wanted = false;
    };
  }, [studio, model, param, value]);
  return read?.value === value ? read.found : undefined;
}
