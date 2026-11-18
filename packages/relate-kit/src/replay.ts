// P03.T06: the recorded demo session (data/demo-session.rl), opened read-only. A read-only open
// never changes the file (P01), and any write fails as `read_only`.
import { openStore, type Store, type StoreOptions } from "./store.ts";

export function openReadOnly(path: string, options: Omit<StoreOptions, "readOnly"> = {}): Store {
  return openStore(path, { ...options, readOnly: true });
}
