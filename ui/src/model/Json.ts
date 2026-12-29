/** Reading of JSON that came from outside: each value is checked for its shape before it is typed. */

/** A JSON object. */
export type JsonObject = Record<string, unknown>;

/** A value that does not have the shape asked for. */
export class ShapeError extends Error {
  /** An error at `path` of the answer. */
  public constructor(path: string, wanted: string) {
    super(`the answer is not as expected: ${path} should be ${wanted}`);
    this.name = "ShapeError";
  }
}

/** One value of an answer, with where it was found. */
export class Json {
  /** The value. */
  private readonly value: unknown;
  /** Where it was found. */
  private readonly path: string;

  /** Wraps `value`, found at `path`. */
  public constructor(value: unknown, path = "answer") {
    this.value = value;
    this.path = path;
  }

  /** Whether `value` is an object with named fields. */
  private static isObject(value: unknown): value is JsonObject {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  /** The field `name` of this object. */
  public field(name: string): Json {
    return new Json(this.object()[name], `${this.path}.${name}`);
  }

  /** Whether this value is null or missing. */
  public isEmpty(): boolean {
    return this.value === null || this.value === undefined;
  }

  /** This value read by `read`, or nothing when it is null or missing. */
  public optional<Read>(read: (json: Json) => Read): Read | undefined {
    return this.isEmpty() ? undefined : read(this);
  }

  /** This value as an object. */
  public object(): JsonObject {
    if (!Json.isObject(this.value)) {
      throw new ShapeError(this.path, "an object");
    }
    return this.value;
  }

  /** This value as text. */
  public text(): string {
    if (typeof this.value !== "string") {
      throw new ShapeError(this.path, "text");
    }
    return this.value;
  }

  /** This value as text, or nothing for any other shape. */
  public either(): string | undefined {
    return typeof this.value === "string" ? this.value : undefined;
  }

  /** This value as a number. */
  public number(): number {
    if (typeof this.value !== "number") {
      throw new ShapeError(this.path, "a number");
    }
    return this.value;
  }

  /** This value as it is when it is a number, else as text. */
  public numberOrText(): number | string {
    return typeof this.value === "number" ? this.value : this.text();
  }

  /** This value as true or false. */
  public boolean(): boolean {
    if (typeof this.value !== "boolean") {
      throw new ShapeError(this.path, "true or false");
    }
    return this.value;
  }

  /** The elements of this list, each read by `read`. */
  public list<Read>(read: (json: Json) => Read): Read[] {
    if (!Array.isArray(this.value)) {
      throw new ShapeError(this.path, "a list");
    }
    return this.value.map((element: unknown, place) => read(new Json(element, `${this.path}[${String(place)}]`)));
  }

  /** The fields of this object, each read by `read`, in their order. */
  public record<Read>(read: (json: Json) => Read): Record<string, Read> {
    const entries = Object.keys(this.object()).map((name) => [name, read(this.field(name))] as const);
    return Object.fromEntries(entries);
  }

  /** This value as one of `choices`. */
  public choice<Choice extends string>(choices: readonly Choice[]): Choice {
    const text = this.text();
    const found = choices.find((choice) => choice === text);
    if (found === undefined) {
      throw new ShapeError(this.path, choices.join(" or "));
    }
    return found;
  }
}
