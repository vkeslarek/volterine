/** The edits still on their way into a drawing, which a save waits for. */

/** Work that ends in an edit, while the core is asked about it. */
export class Edits {
  /** What has not landed yet. */
  private readonly under = new Set<Promise<void>>();

  /** Whether any edit is still on its way. */
  public get busy(): boolean {
    return this.under.size > 0;
  }

  /** Counts `work` until it ends. */
  public add(work: Promise<void>): Promise<void> {
    this.under.add(work);
    return work.finally(() => {
      this.under.delete(work);
    });
  }

  /** Waits until every edit has landed. */
  public async done(): Promise<void> {
    while (this.under.size > 0) {
      await Promise.all(this.under);
    }
  }
}
