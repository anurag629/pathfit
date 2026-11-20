import { isValidElement } from "react";
import { describe, expect, it } from "vitest";
import { richText } from "./chat.tsx";

describe("richText", () => {
  it("turns **bold** into strong and leaves the rest as text", () => {
    const parts = richText("Inês is a **match**, score 66. A * stays.");
    expect(parts[0]).toBe("Inês is a ");
    expect(isValidElement(parts[1])).toBe(true);
    expect((parts[1] as { props: { children: string } }).props.children).toBe("match");
    expect(parts[2]).toBe(", score 66. A * stays.");
  });

  it("leaves text without markers alone", () => {
    expect(richText("plain")).toEqual(["plain"]);
  });
});
