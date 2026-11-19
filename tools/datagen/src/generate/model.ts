// The generated dataset as plain records, before it's written to the store. Keeping it as data
// makes the generator testable without a store and makes the build a dumb writer.

export type Props = Record<string, string | number | boolean | null | string[] | number[]>;

export interface NodeRec {
  label: string;
  /** The key property's value (id, key, name or code, depending on the label). */
  key: string | number;
  props: Props;
}

export interface RelRec {
  type: string;
  from: { label: string; key: string | number };
  to: { label: string; key: string | number };
  props: Props;
}

export interface Dataset {
  version: string;
  seed: number;
  asOf: string;
  nodes: NodeRec[];
  rels: RelRec[];
  /** Texts to embed, by node: label, key, text. */
  embed: { label: string; key: string | number; text: string }[];
  /** Builders built for a purpose, for the golden checks. Not written to the store. */
  cohorts: { clickhouse: string[]; decoys: string[]; clickhouseJobs: string[] };
}

/** The property each label is keyed on; matches the uniqueness constraints in @pathfit/core. */
export const KEY_PROP: Record<string, string> = {
  Builder: "id",
  Skill: "key",
  Category: "name",
  Project: "id",
  Role: "id",
  Company: "id",
  Industry: "name",
  City: "id",
  Country: "code",
  Job: "id",
  School: "id",
  Credential: "id",
  Issuer: "name",
  Language: "code",
  Source: "id",
};

// Month arithmetic lives in @pathfit/core, shared with the builder lane (D-040).
export { fromMonths, toMonths } from "@pathfit/core";
