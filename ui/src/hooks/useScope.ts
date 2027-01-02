/** What the scope does with its run: the look at the screen as the rows come, and auto-set. */

import { useCallback, useEffect, useRef, useState } from "react";

import { Instrument, type Channel } from "../model/Instrument";
import type { ResultSummary } from "../model/ResultAnswers";
import { Scope, type ScopeSettings, type Screen } from "../model/Scope";
import { States, type Drawn } from "../model/State";
import type { Trace } from "../plot/Trace";
import { useStudio, useView } from "./useStudio";
import { useSubjects } from "./useSubjects";

/** A screen as fetched: its stretch and a trace for each channel, by key. */
export interface Picture {
  /** The run it is of, and the last instant that run had reached when it was looked at. */
  readonly run: string;
  readonly last: number;
  readonly screen: Screen;
  /** Whether the automatic mode rolls, the screen being too slow to wait for a trigger. */
  readonly rolling: boolean;
  readonly traces: ReadonlyMap<string, Trace>;
}

/** What the scope of a tab is made of. */
export interface ScopeView {
  readonly summary: ResultSummary | undefined;
  readonly settings: ScopeSettings;
  readonly channels: readonly Channel[];
  /** Seconds a division, and the most offered. */
  readonly per: number;
  readonly most: number;
  /** The stretch the run goes at a time: enough rows for auto-set. */
  readonly stretch: number;
  readonly held: Screen | undefined;
}

/** The scope of `tab`. */
export function useScope(tab: Drawn): ScopeView {
  const subjects = useSubjects();
  const { live: summary, held, board } = tab.results;
  const settings = board.scope ?? Scope.NEW;
  // The run says how far it goes at a time: the setup's stop time is none of a live run.
  const stretch = summary?.stretch ?? 1e-3;
  const channels = Instrument.channels(summary, settings, subjects);
  return {
    summary,
    settings,
    channels,
    per: Scope.per(settings, stretch),
    most: Scope.SLOWEST,
    stretch,
    held,
  };
}

/**
 * Auto-set, of every channel and of the time when asked whole. It is also done by itself for the channels that have no
 * scale yet, once enough rows came: the run stopped, or it went a stretch and for a while, so that what it starts with is
 * behind. One that measured signals still moving is done once more, later, while the run goes and the scales stand as it
 * left them. What has a scale changes otherwise only by the person.
 */
export function useAutoSet(
  view: ScopeView,
  directory: string,
  running: boolean,
  settled: boolean,
): () => Promise<void> {
  const studio = useStudio();
  const latest = useRef(view);
  useEffect(() => {
    latest.current = view;
  }, [view]);
  /** The auto-set to be done again: from which instant, how it was asked, and what it chose. */
  const pending = useRef<{ at: number; asked: "all" | "first"; made: ScopeSettings }>(undefined);
  const auto = useCallback(
    async (asked: "all" | "first" | "new", repeated = false) => {
      const { summary, settings, channels, most, per, stretch } = latest.current;
      const analog = channels.filter((each) => !each.digital);
      const source = analog.find((each) => each.key === settings.source) ?? analog[0];
      if (summary === undefined || source === undefined) {
        return;
      }
      const ordered = [source, ...analog.filter((each) => each !== source)];
      const columns = ordered.map((each) => each.signal.column);
      // A slow screen measures as much of what came as it shows twice.
      const since = Scope.since(summary.reach, Math.max(stretch, 2 * per));
      const answer = await studio.results.auto(directory, summary, columns, since);
      const reaches = await studio.results.reach(directory, summary, columns);
      const [started = 0, reached = 0] = summary.reach ?? [];
      const measured = Scope.whole(answer, reaches, 0, reached - (summary.keptFrom ?? started));
      const keys = ordered.map((each) => each.key);
      studio.results.instrument.set((old) => {
        const from = { ...old, source: source.key };
        const made =
          asked === "first"
            ? Scope.first(from, keys, measured, most)
            : Scope.auto(from, keys, measured, most, asked === "all");
        const [, last = 0] = summary.reach ?? [];
        const moving = !measured.settled && !repeated && summary.state === "running";
        pending.current =
          moving && asked !== "new" ? { at: Scope.again(last, stretch, made.per ?? per), asked, made } : undefined;
        return made;
      });
    },
    [studio, directory],
  );
  const { summary, settings, channels, stretch } = view;
  const unset = channels.filter((each) => !each.digital && settings.channels[each.key] === undefined);
  // The first scale of the scope sets the time too.
  const fresh = Object.keys(settings.channels).length === 0;
  const [first = 0, last = 0] = summary?.reach ?? [];
  const enough = summary?.reach !== undefined && last > first && (!running || (settled && last >= stretch));
  const asked = enough ? unset.map((each) => each.key).join(" ") : "";
  useEffect(() => {
    // The channels without a scale alone ask it: the rows that come do not.
    if (asked !== "") {
      void auto(fresh ? "first" : "new");
    }
  }, [asked, fresh, auto]);
  useEffect(() => {
    const waiting = pending.current;
    if (waiting !== undefined && last >= waiting.at) {
      pending.current = undefined;
      if (Scope.untouched(waiting.made, latest.current.settings)) {
        void auto(waiting.asked, true);
      }
    }
  }, [last, auto]);
  return useCallback(() => auto("all"), [auto]);
}

/**
 * The least and the greatest of each analog channel in the rows the run keeps, by key: looked at anew as rows come and
 * go, a held screen included, so that what is said to be off the screen is so now.
 */
export function useReaches(view: ScopeView, directory: string): ReadonlyMap<string, readonly [number, number]> {
  const studio = useStudio();
  const { summary } = view;
  const analog = view.channels.filter((each) => !each.digital);
  const columns = analog.map((each) => each.signal.column).join(" ");
  const run = summary?.run;
  const [, reached] = summary?.reach ?? [];
  const latest = useRef(view);
  const [found, setFound] = useState<{ run: string; byKey: ReadonlyMap<string, readonly [number, number]> }>();
  const asked = useRef(0);
  const taken = useRef(0);
  useEffect(() => {
    latest.current = view;
  }, [view]);
  useEffect(() => {
    const { summary: read, channels } = latest.current;
    if (read === undefined || reached === undefined || columns === "") {
      return;
    }
    const turn = (asked.current += 1);
    const looked = channels.filter((each) => !each.digital);
    const look = async () => {
      const wanted = looked.map((each) => each.signal.column);
      const reaches = await studio.results.reach(directory, read, wanted);
      if (turn > taken.current) {
        taken.current = turn;
        const byKey = looked.flatMap((each, place) => {
          const ends = reaches[place];
          return ends === undefined ? [] : [[each.key, ends] as const];
        });
        setFound({ run: read.run, byKey: new Map(byKey) });
      }
    };
    // A run replaced between the question and the look: the next rows ask the new one.
    look().catch(() => undefined);
  }, [studio, directory, run, reached, columns]);
  return found !== undefined && found.run === run ? found.byKey : new Map();
}

/** Asks the live run of `directory` to keep what a screen of `per` seconds a division shows. */
export function useKeeping(directory: string, per: number): void {
  const studio = useStudio();
  const job = useView((state) => States.run(state, directory)?.job);
  // A run takes what it is told once it goes.
  const stage = useView((state) => States.run(state, directory)?.status?.stage);
  useEffect(() => {
    void studio.runner.keep(directory, Scope.kept(per));
  }, [studio, directory, per, job, stage]);
}

/** The screen, `width` pixels wide, looked at anew as rows come and as it is set; a held one stays as it was. */
export function useScreen(view: ScopeView, directory: string, width: number): Picture | undefined {
  const studio = useStudio();
  const { summary, settings, channels, per, held } = view;
  const { level, slope, single } = settings;
  const columns = channels.map((each) => each.signal.column).join(" ");
  const analog = channels.filter((each) => !each.digital);
  const column = (analog.find((each) => each.key === settings.source) ?? analog[0])?.signal.column;
  const run = summary?.run;
  const pace = useView((state) => States.run(state, directory)?.status?.reached);
  /** Whether the automatic mode rolled at the last look, at its time a division. */
  const roll = useRef({ per, rolling: false });
  // A screen that is held is not looked at again for the rows that come.
  const reached = held === undefined ? summary?.reach?.[1] : undefined;
  const latest = useRef(view);
  const [picture, setPicture] = useState<Picture | undefined>(undefined);
  const asked = useRef(0);
  const shown = useRef(0);
  useEffect(() => {
    latest.current = view;
  }, [view]);
  useEffect(() => {
    const now = latest.current;
    const read = now.summary;
    if (read?.reach === undefined || width === 0 || columns === "") {
      return;
    }
    const turn = (asked.current += 1);
    const [started, last] = read.reach;
    const first = read.keptFrom ?? started;
    const rolled = roll.current.per === per && roll.current.rolling;
    const rolling = !single && held === undefined && Scope.rolls(per, pace, rolled);
    if (held === undefined) {
      roll.current = { per, rolling };
    }
    const look = async () => {
      let screen = held;
      if (screen === undefined) {
        const find = (before: number, since: number) =>
          studio.results.trigger(directory, read, { column: column ?? 0, level, slope, before, since });
        const looking = { first, last, pace, rolling, single };
        screen =
          column === undefined ? Scope.screen(per, first, last, undefined) : await Scope.look(per, looking, find);
      }
      const wanted = now.channels.map((each) => each.signal.column);
      const traces = await studio.results.traces(directory, read, wanted, screen, Math.round(width));
      // A later look may have come back first, and the screen may have been held, or let go, since this one was asked.
      if (turn > shown.current && latest.current.held === held) {
        shown.current = turn;
        const found = new Map(
          now.channels.flatMap((each, place) => {
            const trace = traces[place];
            return trace === undefined ? [] : [[each.key, trace] as const];
          }),
        );
        setPicture({ run: read.run, last, screen, rolling, traces: found });
        if (single && held === undefined && screen.fired !== undefined) {
          studio.results.instrument.set((old) => ({ ...old, single: false }));
          studio.results.instrument.hold(screen);
        }
      }
    };
    // A run replaced or a folder left behind between two looks: the next one finds the new, and with none to come the
    // picture there is stands for the last.
    look().catch(() => {
      setPicture((old) => (old === undefined ? old : { ...old, last }));
    });
  }, [studio, directory, run, reached, columns, column, per, held, level, slope, single, width, pace]);
  // The picture of the live run before is none of this one.
  return picture?.run === run ? picture : undefined;
}
