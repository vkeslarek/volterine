import { useEffect, useState } from "react";

import { useStudio } from "./useStudio";

/** What `ask` answers, asked once when the component appears, and a way to put a newer answer in its place. */
export function useAsked<Answer>(ask: () => Promise<Answer>): [Answer | undefined, (answer: Answer) => void] {
  const studio = useStudio();
  const [answer, setAnswer] = useState<Answer>();
  const [asking] = useState(() => ask);
  useEffect(() => {
    void studio.projects.attempt(async () => {
      setAnswer(await asking());
    });
  }, [studio, asking]);
  return [answer, setAnswer];
}
