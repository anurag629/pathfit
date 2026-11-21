import { describe, expect, test } from "vitest";
import { SkillMatcher, type SkillVocab } from "./mentions.ts";

const vocab: SkillVocab[] = [
  { key: "javascript", name: "JavaScript", names: ["JS", "ECMAScript"] },
  { key: "react", name: "React", names: ["React.js", "ReactJS"] },
  { key: "angular", name: "Angular", names: [] },
  { key: "html", name: "HTML", names: ["HTML5"] },
  { key: "css", name: "CSS", names: [] },
  { key: "go", name: "Go", names: ["Golang"] },
  { key: "c#", name: "C#", names: [] },
  { key: "c++", name: "C++", names: [] },
  { key: ".net", name: ".NET", names: [] },
  { key: "node.js", name: "Node.js", names: ["Node"] },
  { key: "apache kafka", name: "Apache Kafka", names: ["Kafka"] },
  { key: "kafka streams", name: "Kafka Streams", names: [] },
  { key: "amazon web services", name: "AWS", names: ["Amazon Web Services"] },
];
const matcher = new SkillMatcher(vocab);
const keys = (text: string) => matcher.find(text).map((m) => m.key);

describe("SkillMatcher", () => {
  test("reads the job dataset's run-on skills text", () => {
    expect(
      keys("HTML, CSS, JavaScript Frontend frameworks (e.g., React, Angular) User experience (UX)"),
    ).toEqual(["html", "css", "javascript", "react", "angular"]);
  });

  test("short names count only in their own case, and never inside a longer word", () => {
    expect(keys("We go fast and use Google Cloud")).toEqual([]);
    expect(keys("Services in Go, some Golang tooling")).toEqual(["go"]);
    expect(keys("aws or AWS")).toEqual(["amazon web services"]);
  });

  test("names with punctuation match next to punctuation", () => {
    expect(keys("C#/.NET and C++; also Node.js.")).toEqual(["c#", ".net", "c++", "node.js"]);
  });

  test("the longer name wins where two overlap", () => {
    expect(keys("Kafka Streams apps on Apache Kafka")).toEqual(["kafka streams", "apache kafka"]);
  });

  test("each skill once, at its first mention, with the words as written", () => {
    const found = matcher.find("reactjs first, then React again");
    expect(found).toEqual([{ key: "react", name: "React", matched: "reactjs", index: 0 }]);
  });
});
