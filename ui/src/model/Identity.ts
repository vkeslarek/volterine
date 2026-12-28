/**
 * What tells an element of a drawing from every other for as long as it lives. A name is what the person reads and may
 * change; a curve holds the identity, so that it stays on its probe or its part through a rename.
 */
export class Identity {
  /** A new identity, which no element has had. */
  public static fresh(): string {
    return crypto.randomUUID().replaceAll("-", "").slice(0, 12);
  }
}
