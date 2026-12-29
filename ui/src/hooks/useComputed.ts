/** What the core computes over the result in view: the curves of expressions, the measurements and the functions. */

import { useEffect, useMemo, useState } from "react";

import type { Answered, FunctionEntry } from "../model/Computed";
import type { Target } from "../model/Computing";
import { Measures } from "../model/Measures";
import type { PlotState } from "../model/Plot";
import type { ResultSummary } from "../model/ResultAnswers";
import { Results } from "../model/Results";
import { States } from "../model/State";
import { useStudio, useView } from "./useStudio";
import { useSubjects } from "./useSubjects";

/** What a text is asked over: the result in view of the drawing as it is; none while the run goes. */
export function useTarget(summary: ResultSummary | undefined): Target | undefined {
  const directory = useView((state) => States.active(state)?.directory);
  const design = useView((state) => States.active(state)?.design);
  return useMemo(
    () =>
      summary === undefined || directory === undefined || design === undefined || summary.state === "running"
        ? undefined
        : { directory, summary, design },
    [summary, directory, design],
  );
}

/** The functions of expressions. */
export function useFunctions(): readonly FunctionEntry[] {
  const studio = useStudio();
  const [functions, setFunctions] = useState<readonly FunctionEntry[]>([]);
  useEffect(() => {
    void studio.projects.attempt(async () => {
      setFunctions(await studio.computing.functions());
    });
  }, [studio]);
  return functions;
}

/** The result with the curves that the expressions of its plot give, and why each of the others gives none. */
export function useDerived(summary: ResultSummary | undefined, plot: PlotState | undefined) {
  const studio = useStudio();
  const target = useTarget(summary);
  const texts = JSON.stringify(
    (plot?.curves ?? []).flatMap(({ subject }) => (subject.kind === "expression" ? [subject.text] : [])),
  );
  const [fetched, setFetched] = useState<{ run: string; answers: ReadonlyMap<string, Answered> }>();
  useEffect(() => {
    if (target === undefined) {
      return undefined;
    }
    let wanted = true;
    const written: unknown = JSON.parse(texts);
    void studio.projects.attempt(async () => {
      const answers = new Map<string, Answered>();
      for (const text of Array.isArray(written) ? written.map(String) : []) {
        const { directory, summary: asked } = target;
        const request = ["expression", text, target.design];
        const answer = await studio.results.read(directory, asked, request, () => studio.computing.curve(target, text));
        // None of a result that a run has replaced meanwhile: the next one is asked in its turn.
        if (answer === undefined) {
          return;
        }
        answers.set(text, answer);
      }
      if (wanted) {
        setFetched({ run: target.summary.run, answers });
      }
    });
    return () => {
      wanted = false;
    };
  }, [studio, target, texts]);
  const held = fetched !== undefined && fetched.run === summary?.run ? fetched.answers : undefined;
  return useMemo(() => Results.derived(summary, plot, held), [summary, plot, held]);
}

/** The text and the answer of each measurement of the plot, by its number. */
export function useMeasured(summary: ResultSummary, plot: PlotState) {
  const studio = useStudio();
  const target = useTarget(summary);
  const subjects = useSubjects();
  const requests = JSON.stringify(
    plot.measures.map((measure) => [measure.id, Measures.text(measure, subjects), Measures.range(measure, plot)]),
  );
  const [fetched, setFetched] = useState<{ run: string; answers: ReadonlyMap<number, Answered> }>();
  useEffect(() => {
    if (target === undefined) {
      return undefined;
    }
    let wanted = true;
    void studio.projects.attempt(async () => {
      const answers = new Map<number, Answered>();
      for (const [id, text, range] of Results.requests(requests)) {
        const { directory, summary: asked } = target;
        const ask = () => studio.computing.measure(target, text, range);
        const request = ["measurement", text, range, target.design];
        const answer = await studio.results.read(directory, asked, request, ask);
        if (answer === undefined) {
          return;
        }
        answers.set(id, answer);
      }
      if (wanted) {
        setFetched({ run: target.summary.run, answers });
      }
    });
    return () => {
      wanted = false;
    };
  }, [studio, target, requests]);
  return fetched?.run === summary.run ? fetched.answers : new Map<number, Answered>();
}
