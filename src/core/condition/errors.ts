/** An error in a rule condition, with the character offset where it was found. */
export class ConditionError extends Error {
  constructor(
    message: string,
    readonly offset: number,
  ) {
    super(message);
    this.name = "ConditionError";
  }
}
