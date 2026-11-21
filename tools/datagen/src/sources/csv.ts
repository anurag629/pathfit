// P12: a streaming CSV reader for the Kaggle files. The job file is 1.7 GB, and the profile file
// has quoted fields with newlines inside them (JSON lists, multi-line text), so a line-by-line
// split doesn't work. RFC 4180: fields may be quoted, "" is a quote inside a quoted field.
import { createReadStream } from "node:fs";

/** Parses CSV text that arrives in pieces. Call push() per piece, then end(). */
export class CsvParser {
  private field = "";
  private row: string[] = [];
  private quoted = false;
  /** A quote seen inside a quoted field: either "" (escaped) or the field's end. */
  private pendingQuote = false;
  private readonly rows: string[][] = [];

  push(chunk: string): string[][] {
    for (let i = 0; i < chunk.length; i++) {
      const c = chunk[i] as string;
      if (this.pendingQuote) {
        this.pendingQuote = false;
        if (c === '"') {
          this.field += '"';
          continue;
        }
        this.quoted = false;
      }
      if (this.quoted) {
        if (c === '"') this.pendingQuote = true;
        else this.field += c;
        continue;
      }
      if (c === '"' && this.field === "") this.quoted = true;
      else if (c === ",") this.endField();
      else if (c === "\n") this.endRow();
      else if (c !== "\r") this.field += c;
    }
    return this.rows.splice(0);
  }

  end(): string[][] {
    if (this.pendingQuote) {
      this.pendingQuote = false;
      this.quoted = false;
    }
    if (this.quoted) throw new Error("CSV ends inside a quoted field");
    if (this.field !== "" || this.row.length > 0) this.endRow();
    return this.rows.splice(0);
  }

  private endField() {
    this.row.push(this.field);
    this.field = "";
  }

  private endRow() {
    this.endField();
    this.rows.push(this.row);
    this.row = [];
  }
}

/** Every record of a CSV file as an object keyed by the header, read in a stream. */
export async function* readCsv(path: string): AsyncGenerator<Record<string, string>> {
  const parser = new CsvParser();
  let header: string[] | null = null;
  const toRecord = (row: string[]) => {
    const out: Record<string, string> = {};
    (header as string[]).forEach((name, i) => {
      out[name] = row[i] ?? "";
    });
    return out;
  };
  for await (const chunk of createReadStream(path, { encoding: "utf8" })) {
    for (const row of parser.push(chunk as string)) {
      if (!header) header = row.map((h) => h.replace(/^﻿/, "").trim());
      else yield toRecord(row);
    }
  }
  for (const row of parser.end()) {
    if (!header) header = row;
    else yield toRecord(row);
  }
}

/** The header row of a CSV file. */
export async function csvHeader(path: string): Promise<string[]> {
  for await (const record of readCsv(path)) return Object.keys(record);
  return [];
}
