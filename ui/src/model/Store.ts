/** The state and the changes every part of the studio makes to it. */

import { createStore, type StoreApi } from "zustand/vanilla";

import { States, type State, type Tab, type Theme } from "./State";
import { Sheet } from "./Sheet";
import type { Shelf } from "./Shelf";

/** The store of the state. */
export class Store {
  /** What zustand holds, for the views to follow. */
  public readonly api: StoreApi<State>;

  /** A store with nothing open. */
  public constructor(theme: Theme = "system", parent?: string, shelf?: Shelf) {
    this.api = createStore<State>(() => States.initial(theme, parent, shelf));
  }

  /** The state now. */
  public get(): State {
    return this.api.getState();
  }

  /** Changes some fields. */
  public set(changes: Partial<State>): void {
    this.api.setState(changes);
  }

  /** The tab in view. */
  public tab(): Tab | undefined {
    return States.active(this.get());
  }

  /** The sheet in view; nothing before the catalog and a project are there. */
  public sheet(directory = this.get().active): Sheet | undefined {
    const { catalog, tabs } = this.get();
    const tab = tabs.find((each) => each.directory === directory);
    return catalog === undefined || tab === undefined ? undefined : new Sheet(tab.design, catalog);
  }

  /** Changes one tab. */
  public update(changes: Partial<Tab>, directory = this.get().active): void {
    const tabs = this.get().tabs.map((tab) => (tab.directory === directory ? { ...tab, ...changes } : tab));
    this.set({ tabs });
  }
}
