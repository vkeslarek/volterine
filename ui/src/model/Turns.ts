/** Work that is done one at a time, where of each asker only the last wanted is done. */

/** One that waits. */
interface Waiting {
  /** Does it and answers. */
  readonly run: () => Promise<void>;
  /** Answers that it will not be done. */
  readonly drop: () => void;
}

/** The turns. */
export class Turns {
  /** What waits, by who asks. */
  private readonly waiting = new Map<number, Waiting>();
  /** Whether one is being done. */
  private busy = false;

  /**
   * What `work` answers, done when its turn comes; none, without doing it, when `asker` asks again before that.
   */
  public take<Answer>(asker: number, work: () => Promise<Answer>): Promise<Answer | undefined> {
    return new Promise((resolve, reject) => {
      this.waiting.get(asker)?.drop();
      this.waiting.set(asker, {
        run: () => work().then(resolve, reject),
        drop: () => {
          resolve(undefined);
        },
      });
      void this.turn();
    });
  }

  /** Does what waits, one after another. */
  private async turn(): Promise<void> {
    if (this.busy) {
      return;
    }
    this.busy = true;
    for (let next = this.waiting.entries().next(); !next.done; next = this.waiting.entries().next()) {
      const [asker, waiting] = next.value;
      this.waiting.delete(asker);
      await waiting.run();
    }
    this.busy = false;
  }
}
