/** Undo and redo: the designs that came before and, after an undo, those that were undone. */

import type { Design } from "./Design";

/** How many changes are kept. */
const KEPT = 200;

/** The past and future of a design. */
export class History {
  /** Designs before the present one, the latest last. */
  private readonly past: readonly Design[];
  /** Designs undone, the next one last. */
  private readonly future: readonly Design[];

  /** A history with `past` and `future`. */
  private constructor(past: readonly Design[], future: readonly Design[]) {
    this.past = past;
    this.future = future;
  }

  /** A history with nothing in it. */
  public static empty(): History {
    return new History([], []);
  }

  /** After a change that replaced `previous`. */
  public changed(previous: Design): History {
    return new History([...this.past, previous].slice(-KEPT), []);
  }

  /**
   * The history with `present` as the drawing in view: a last step that now leads from `present` to itself, having come
   * to nothing, is dropped. The settings of the runs are no part of a step.
   */
  public settled(present: Design): History {
    const last = this.past.at(-1);
    const nothing = last !== undefined && JSON.stringify({ ...last, run: present.run }) === JSON.stringify(present);
    return nothing ? new History(this.past.slice(0, -1), this.future) : this;
  }

  /** The design before `present`, and the history then; nothing at the start. */
  public undo(present: Design): { design: Design; history: History } | undefined {
    const design = this.past.at(-1);
    if (design === undefined) {
      return undefined;
    }
    return { design, history: new History(this.past.slice(0, -1), [...this.future, present]) };
  }

  /** The design that was undone last, and the history then. */
  public redo(present: Design): { design: Design; history: History } | undefined {
    const design = this.future.at(-1);
    if (design === undefined) {
      return undefined;
    }
    return { design, history: new History([...this.past, present], this.future.slice(0, -1)) };
  }

  /** Whether there is a change to undo. */
  public canUndo(): boolean {
    return this.past.length > 0;
  }

  /** Whether there is a change to redo. */
  public canRedo(): boolean {
    return this.future.length > 0;
  }
}
