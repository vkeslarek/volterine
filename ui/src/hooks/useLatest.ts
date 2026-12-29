/** Asking the core as often as it answers, and always for what is wanted last. */

import { useEffect, useRef, useState } from "react";

import { useStudio } from "./useStudio";

/**
 * What `ask` answers for the latest `ask`. One request is out at a time; while it is, the last one wanted replaces those
 * waiting. Until an answer comes, the one before stays. Nothing is asked and nothing answered without `ask`.
 */
export function useLatest<Answer>(ask: (() => Promise<Answer>) | undefined): Answer | undefined {
  const studio = useStudio();
  const [answer, setAnswer] = useState<Answer | undefined>(undefined);
  const wanted = useRef<(() => Promise<Answer>) | undefined>(undefined);
  const busy = useRef(false);
  useEffect(() => {
    wanted.current = ask;
    if (busy.current || ask === undefined) {
      return;
    }
    busy.current = true;
    void (async () => {
      for (let next = wanted.current; next !== undefined; next = wanted.current) {
        wanted.current = undefined;
        await studio.projects.attempt(async () => {
          setAnswer(await next());
        });
      }
      busy.current = false;
    })();
  }, [studio, ask]);
  return ask === undefined ? undefined : answer;
}
