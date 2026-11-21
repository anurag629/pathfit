import { describe, expect, test } from "vitest";
import { CsvParser } from "./csv.ts";

const parse = (pieces: string[]) => {
  const p = new CsvParser();
  return [...pieces.flatMap((s) => p.push(s)), ...p.end()];
};

describe("CsvParser", () => {
  test("quoted commas, escaped quotes and newlines inside a field", () => {
    const text = 'a,b,c\r\n1,"x, y","say ""hi"""\n2,"line one\nline two",\n';
    expect(parse([text])).toEqual([
      ["a", "b", "c"],
      ["1", "x, y", 'say "hi"'],
      ["2", "line one\nline two", ""],
    ]);
  });

  test("gives the same rows however the text is split into pieces", () => {
    const text = 'id,json\n1,"[{""title"": ""Engineer""}]"\n2,plain';
    const whole = parse([text]);
    for (let cut = 1; cut < text.length; cut++) {
      expect(parse([text.slice(0, cut), text.slice(cut)])).toEqual(whole);
    }
    expect(whole[1]).toEqual(["1", '[{"title": "Engineer"}]']);
  });

  test("a file without a final newline still yields its last row", () => {
    expect(parse(["a,b\n1,2"])).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});
