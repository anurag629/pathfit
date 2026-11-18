// Two connections on one store, overlapping write transactions on the same node. Runs in its own
// process so a blocking lock can't hang the test runner. Prints one JSON line with the outcome.
import { Database, RelateError } from "@relate/relate";

const db = Database.open(process.env.STORE);
db.connect().query("CREATE (:Counter {id: 1, n: 0})");
const a = db.connect();
const b = db.connect();
const events = [];
let error = null;

function attempt(label, fn) {
  try {
    fn();
    events.push(`${label}: ok`);
  } catch (e) {
    events.push(`${label}: error`);
    error ??= {
      at: label,
      isRelateError: e instanceof RelateError,
      code: e.code ?? null,
      gqlStatus: e.gqlStatus ?? null,
      stage: e.stage ?? null,
      retryable: e.retryable ?? null,
      message: e.message,
    };
    throw e;
  }
}

try {
  attempt("a.begin", () => a.begin());
  attempt("b.begin", () => b.begin());
  attempt("a.set", () => a.query("MATCH (c:Counter {id: 1}) SET c.n = c.n + 1"));
  attempt("b.set", () => b.query("MATCH (c:Counter {id: 1}) SET c.n = c.n + 10"));
  attempt("a.commit", () => a.commit());
  attempt("b.commit", () => b.commit());
} catch {
  for (const conn of [a, b]) {
    try {
      conn.rollback();
    } catch {}
  }
}
const n = db.connect().query("MATCH (c:Counter {id: 1}) RETURN c.n AS n").single().n;
console.log(JSON.stringify({ events, error, finalN: n }));
