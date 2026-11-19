// Test support with no vitest import, so child processes can use it too.

export const quietLog = { info() {}, warn() {} };

/** Ids id-1, id-2, ... and a clock that starts at a fixed time and moves on demand. */
export function testClock(start = "2026-11-19T10:00:00.000Z") {
  let ms = Date.parse(start);
  let n = 0;
  return {
    ids: () => `id-${++n}`,
    now: () => ms,
    advance(byMs: number) {
      ms += byMs;
    },
  };
}
