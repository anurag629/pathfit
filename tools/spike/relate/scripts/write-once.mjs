// Opens $STORE, runs $CYPHER once and exits, so the writer lock is released when the process ends.
import { Database } from "@relate/relate";

Database.open(process.env.STORE).connect().query(process.env.CYPHER);
