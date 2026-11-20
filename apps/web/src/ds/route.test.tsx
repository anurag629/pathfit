// @vitest-environment jsdom
// P08.AC2: a near miss is visibly different from a full match on the route, by line pattern and
// end as well as colour, so it reads in greyscale and to a screen reader.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { Route, RouteMap, type RouteProps } from "./route.tsx";

afterEach(cleanup);

const kafka: RouteProps = {
  requirement: { name: "Apache Kafka", must: true, minLevel: 2 },
  tier: "direct",
  claim: { level: 2, years: 1.7 },
  evidence: [{ kind: "project", title: "Ad events pipeline", from: "2025-03", to: null }],
};
const clickhouse: RouteProps = {
  requirement: { name: "ClickHouse", must: true, minLevel: 2 },
  tier: "near_miss",
  via: { name: "PostgreSQL" },
  claim: { level: 4, years: 6.1 },
  sentence: "Inês has PostgreSQL, one step from ClickHouse, but not ClickHouse itself.",
};

const lines = (el: HTMLElement) =>
  [...el.querySelectorAll(".pf-seg__line")].map((l) => l.className.replace("pf-seg__line ", ""));

describe("near misses on the route (P08.AC2)", () => {
  test("a full match is a solid line to a reached terminus", () => {
    render(<Route {...kafka} origin="Inês Duarte" />);
    const route = screen.getByRole("group", { name: "Apache Kafka: direct" });
    expect(lines(route)).toEqual(["pf-seg__line--held"]);
    expect(route.querySelector(".pf-terminus--reached")).not.toBeNull();
    expect(within(route).getByText("level 2 · 1.7 y")).toBeTruthy();
  });

  test("a near miss runs through its neighbour on a dashed line to an open terminus", () => {
    render(<Route {...clickhouse} origin="Inês Duarte" />);
    const route = screen.getByRole("group", { name: "ClickHouse: near miss" });
    expect(lines(route)).toEqual(["pf-seg__line--held", "pf-seg__line--near"]);
    expect(route.querySelector(".pf-terminus--open")).not.toBeNull();
    expect(route.querySelector(".pf-terminus--reached")).toBeNull();
    expect(within(route).getByText("PostgreSQL")).toBeTruthy();
    expect(within(route).getByText("one skill away")).toBeTruthy();
    expect(within(route).getByText(clickhouse.sentence as string)).toBeTruthy();
  });

  test("on one map, the two read differently", () => {
    render(
      <RouteMap
        builder="Inês Duarte"
        job="Senior Analytics Engineer"
        requirements={[kafka, clickhouse]}
      />,
    );
    const map = screen.getByRole("region", {
      name: "Routes from Inês Duarte to Senior Analytics Engineer",
    });
    const groups = within(map).getAllByRole("group");
    expect(groups.map((g) => g.getAttribute("aria-label"))).toEqual([
      "Apache Kafka: direct",
      "ClickHouse: near miss",
    ]);
    expect(lines(groups[0] as HTMLElement)).not.toContain("pf-seg__line--near");
    expect(groups[1]?.className).toContain("pf-route--near_miss");
  });

  test("the stylesheet draws the near line dashed and the held line solid", () => {
    const css = readFileSync(join(__dirname, "../styles/components.css"), "utf8");
    const rule = (selector: string) => {
      const at = css.indexOf(`${selector} {`);
      expect(at, selector).toBeGreaterThanOrEqual(0);
      return css.slice(at, css.indexOf("}", at));
    };
    expect(rule(".pf-seg__line--near")).toMatch(/repeating-linear-gradient/);
    expect(rule(".pf-seg__line--held")).not.toMatch(/gradient/);
    expect(rule(".pf-terminus--open")).toMatch(/dashed|dotted/);
  });
});
