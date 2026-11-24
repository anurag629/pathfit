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
    expect(richText("a - b\n-5 degrees")).toEqual(["a - b\n-5 degrees"]);
  });

  it("shows a markdown heading as a bold line, without its hashes (Q-026)", () => {
    const parts = richText("Roles:\n### Projects\nCarrier rate quotes API.");
    const head = parts.find(isValidElement) as { props: { className: string; children: string } };
    expect(head.props.className).toBe("pf-turn__head");
    expect(head.props.children).toBe("Projects");
    expect(parts.filter((p) => typeof p === "string").join("")).not.toContain("#");
  });

  it("turns '- ' lines into list items, keeping their bold", () => {
    const parts = richText(
      "Fits:\n\n- **Data Engineer**: 67\n* Staff Data Engineer: 58\n\nThat's all.",
    );
    expect(parts[0]).toBe("Fits:\n");
    const items = parts.filter(isValidElement) as {
      props: { className: string; children: unknown[] };
    }[];
    expect(items.map((p) => p.props.className)).toEqual(["pf-turn__item", "pf-turn__item"]);
    const first = items[0]?.props.children ?? [];
    expect(isValidElement(first[0])).toBe(true);
    expect(first[1]).toBe(": 67");
    expect(items[1]?.props.children).toEqual(["Staff Data Engineer: 58"]);
    expect(parts.at(-1)).toBe("\nThat's all.");
  });
});
