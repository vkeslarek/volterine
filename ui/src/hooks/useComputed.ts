/** What the core computes over the result in view: the curves of expressions, the measurements and the functions. */

import { useEffect, useMemo, useRef, useState } from "react";

import type { Answered, FunctionEntry } from "../model/Computed";
import type { Target } from "../model/Computing";
import { Measures } from "../model/Measures";
import type { PlotState } from "../model/Plot";
import type { ResultSummary } from "../model/ResultAnswers";
import { Results } from "../model/Results";
import { States } from "../model/State";
import { useLatest } from "./useLatest";
import { useStudio, useView } from "./useStudio";
import { useSubjects } from "./useSubjects";

/**
 * What a text is asked over: the result in view of the drawing as it is. None while the run goes, unless `going` says
 * that what came will do.
 */
export function useTarget(summary: ResultSummary | undefined, going = false): Target | undefined {
  const directory = useView((state) => States.active(state)?.directory);
  const design = useView((state) => States.active(state)?.design);
  return useMemo(
    () =>
      summary === undefined ||
      directory === undefined ||
      design === undefined ||
      (summary.state === "running" && !going)
        ? undefined
        : { directory, summary, design },
    [summary, directory, design, going],
  );
}

/** Milliseconds from the answer of the measurements of a run that goes to the next time they are asked. */
const SO_FAR = 2000;

/** Whether the run of the result `summary` tells of goes now, and is not held. */
export function useGoing(summary: ResultSummary): boolean {
  const held = useView((state) => state.run?.directory === state.active && state.run.status?.state === "paused");
  return summary.state === "running" && !held;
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
  // By the curves alone: a range or a cursor moved gives the same result, and nothing is asked of it anew.
  const curves = plot?.curves;
  return useMemo(() => Results.derived(summary, curves, held), [summary, curves, held]);
}

/** The answer of each measurement of the plot, by its number: that of the range before while the new one is asked for, and never that of another text. */
export function useMeasured(summary: ResultSummary, plot: PlotState) {
  const studio = useStudio();
  const going = useGoing(summary);
  // While the run goes the rows are taken as they were at the last ask, and anew a while after its answer.
  const [taken, setTaken] = useState(summary);
  const latest = useRef(summary);
  const over = going && taken.run === summary.run ? taken : summary;
  const target = useTarget(over, true);
  const subjects = useSubjects();
  const requests = JSON.stringify(
    plot.measures.map((measure) => [measure.id, Measures.text(measure, subjects), Measures.range(measure, plot)]),
  );
  const ask = useMemo(() => {
    if (target === undefined) {
      return undefined;
    }
    return async () => {
      const answers = new Map<number, { text: string; answer: Answered }>();
      for (const [id, text, range] of Results.requests(requests)) {
        const { directory, summary: asked } = target;
        const measured = () => studio.computing.measure(target, text, range);
        const request = ["measurement", text, range, target.design];
        const answer = await studio.results.read(directory, asked, request, measured);
        // None of a result that a run has replaced meanwhile.
        if (answer === undefined) {
          return undefined;
        }
        answers.set(id, { text, answer });
      }
      return { run: target.summary.run, answers };
    };
  }, [studio, target, requests]);
  const fetched = useLatest(ask);
  useEffect(() => {
    latest.current = summary;
  }, [summary]);
  useEffect(() => {
    if (!going) {
      return undefined;
    }
    const due = setTimeout(() => {
      setTaken(latest.current);
    }, SO_FAR);
    return () => {
      clearTimeout(due);
    };
  }, [going, fetched]);
  const answers = fetched?.run === summary.run ? fetched.answers : undefined;
  return new Map(
    Results.requests(requests).flatMap(([id, text]): [number, Answered][] => {
      const held = answers?.get(id);
      return held?.text === text ? [[id, held.answer]] : [];
    }),
  );
}
