// P03.T04: schema statements, safe to run on every boot. Each statement must say IF NOT EXISTS,
// so a second run is a no-op; the result counters show what was actually added. Relate accepts
// index and constraint DDL inside a transaction, so it goes through the normal write queue.
import type { Store } from "./store.ts";

export interface DdlReport {
  statements: number;
  indexesAdded: number;
  constraintsAdded: number;
}

export async function applyDdl(store: Store, statements: string[]): Promise<DdlReport> {
  const report: DdlReport = { statements: statements.length, indexesAdded: 0, constraintsAdded: 0 };
  for (const statement of statements) {
    if (!/\bIF\s+NOT\s+EXISTS\b/i.test(statement)) {
      throw new Error(`DDL must be idempotent (IF NOT EXISTS): ${statement.slice(0, 80)}`);
    }
    const result = await store.write((tx) => tx.run(statement));
    report.indexesAdded += result.stats.indexes_added;
    report.constraintsAdded += result.stats.constraints_added;
  }
  return report;
}
