// Relate returns integers as `number` up to 2^53 - 1 and as `bigint` beyond (P01).

/** A Relate integer or float as a JS number. Throws for a bigint that doesn't fit exactly. */
export function num(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "bigint") {
    if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
      throw new RangeError(`${value} doesn't fit in a JS number`);
    }
    return Number(value);
  }
  throw new TypeError(`expected a number, got ${value === null ? "null" : typeof value}`);
}
