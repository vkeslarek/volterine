import { useState } from "react";

import { useInSight } from "../../hooks/useInSight";
import { useStudio } from "../../hooks/useStudio";
import { Results } from "../../model/Results";
import { ResultRow } from "../../model/ResultRow";
import type { Drawn } from "../../model/State";
import { ResultMenu, type MenuAt } from "./ResultMenu";
import { ResultTab } from "./ResultTab";

/** A tab for each result of the project and one for the live run, in one row that the wheel turns. */
export function ResultTabs(props: { tab: Drawn }) {
  const studio = useStudio();
  const [menu, setMenu] = useState<MenuAt>();
  const { tab } = props;
  const { instrument, live, list } = tab.results;
  const seen = useInSight<HTMLButtonElement>(instrument);
  const front = instrument ? undefined : Results.shown(tab)?.run;
  return (
    <div className="result-row">
      <div
        className="result-tabs"
        role="tablist"
        aria-label="Results"
        onWheel={(event) => {
          // The row shows no bar: the wheel turns it.
          event.currentTarget.scrollLeft += event.deltaY;
        }}
      >
        {ResultRow.ordered(list).map((each) => (
          <ResultTab key={each.run} summary={each} front={each.run === front} menu={setMenu} />
        ))}
        {live === undefined && !instrument ? null : (
          <button
            ref={seen}
            type="button"
            role="tab"
            aria-selected={instrument}
            onClick={() => {
              studio.results.watch();
            }}
          >
            Live
          </button>
        )}
      </div>
      {ResultRow.much(list) ? (
        <button type="button" onClick={() => void studio.closing.close(ResultRow.older(list))}>
          Close all but the newest of each analysis
        </button>
      ) : null}
      {menu === undefined ? null : (
        <ResultMenu
          at={menu}
          list={list}
          done={() => {
            setMenu(undefined);
          }}
        />
      )}
    </div>
  );
}
