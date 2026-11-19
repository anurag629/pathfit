// P05.T01: the session graph's schema. Applied at boot next to the domain DDL, through
// relate-kit's applyDdl (every statement is IF NOT EXISTS, so it runs on every boot).

export const LOOM_SCHEMA_VERSION = 1;

/** The labels Loom writes. They carry no `src`: they are the provenance (D-031). */
export const SESSION_LABELS = ["Session", "Entry", "ToolCall", "ToolExecution", "Confirmation"];

export const LOOM_DDL: string[] = [
  "CREATE CONSTRAINT loom_session_id IF NOT EXISTS FOR (n:Session) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT loom_entry_id IF NOT EXISTS FOR (n:Entry) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT loom_tool_call_id IF NOT EXISTS FOR (n:ToolCall) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT loom_execution_id IF NOT EXISTS FOR (n:ToolExecution) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT loom_confirmation_id IF NOT EXISTS FOR (n:Confirmation) REQUIRE n.id IS UNIQUE",
  "CREATE INDEX loom_entry_session IF NOT EXISTS FOR (n:Entry) ON (n.session)",
  "CREATE INDEX loom_execution_session IF NOT EXISTS FOR (n:ToolExecution) ON (n.session)",
];
