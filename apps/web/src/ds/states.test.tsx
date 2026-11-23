// @vitest-environment jsdom
// P08.AC3: every error the server can send shows a readable message, and a screen that breaks
// says so; neither leaves the page blank.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { Thread } from "../chat/thread.tsx";
import { SHOWN_CODES, States } from "../pages/states.tsx";
import { ScreenBoundary } from "./boundary.tsx";
import { errorMessage, Notice } from "./notice.tsx";

afterEach(cleanup);

describe("readable errors (P08.AC3)", () => {
  test("every code renders as an alert with its title, its next step and the code", () => {
    for (const code of SHOWN_CODES) {
      const { unmount } = render(<Notice kind="error" code={code} />);
      const alert = screen.getByRole("alert");
      const { title, hint } = errorMessage(code);
      expect(alert.textContent, code).toContain(title);
      expect(alert.textContent, code).toContain(hint);
      // A missing key is a step to take, so its code isn't printed (Q-010); every fault's is.
      if (code === "no_key") expect(alert.textContent, code).not.toContain(code);
      else expect(alert.textContent, code).toContain(code);
      unmount();
    }
  });

  test("the states page shows every one of them", () => {
    render(<States />);
    expect(screen.getAllByRole("alert")).toHaveLength(SHOWN_CODES.length);
    expect(screen.getAllByRole("status")).toHaveLength(2);
  });

  test("a provider failing mid-chat says so, with its words and a way to Settings", () => {
    render(
      <Thread
        items={[
          { kind: "user", text: "Hello" },
          { kind: "note", tone: "error", text: "401 Incorrect API key", code: "provider_auth" },
        ]}
        busy={false}
        onAnswer={() => {}}
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("The provider refused the key");
    expect(alert.textContent).toContain("401 Incorrect API key");
    expect(screen.getByRole("link", { name: "Open Settings" }).getAttribute("href")).toMatch(
      /^\/settings\?next=/,
    );
  });
});

function Broken(): never {
  throw new Error("cannot read the routes");
}

function Missing(): never {
  throw new TypeError("Failed to fetch dynamically imported module: /assets/canvas-1.js");
}

function Counter() {
  const [n, setN] = useState(0);
  return (
    <button type="button" onClick={() => setN(n + 1)}>
      Clicked {n}
    </button>
  );
}

describe("a broken screen is never blank", () => {
  test("a throw while drawing shows what happened and a way out", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ScreenBoundary resetKey="/explorer">
        <Broken />
      </ScreenBoundary>,
    );
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("This screen broke");
    expect(alert.textContent).toContain("cannot read the routes");
    expect(screen.getByRole("button", { name: "Reload the page" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to the start" }).getAttribute("href")).toBe("/");
    quiet.mockRestore();
  });

  test("a part that didn't load says to reload", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ScreenBoundary>
        <Missing />
      </ScreenBoundary>,
    );
    expect(screen.getByRole("alert").textContent).toContain("Part of this page didn't load");
    quiet.mockRestore();
  });

  test("a working screen keeps its state when the URL changes under it (a new chat's stream)", () => {
    const { rerender } = render(
      <ScreenBoundary resetKey="/chat/new">
        <Counter />
      </ScreenBoundary>,
    );
    fireEvent.click(screen.getByRole("button"));
    rerender(
      <ScreenBoundary resetKey="/chat/abc">
        <Counter />
      </ScreenBoundary>,
    );
    expect(screen.getByRole("button").textContent).toBe("Clicked 1");
  });

  test("leaving a broken screen clears the error", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(
      <ScreenBoundary resetKey="/explorer">
        <Broken />
      </ScreenBoundary>,
    );
    rerender(
      <ScreenBoundary resetKey="/search">
        <Counter />
      </ScreenBoundary>,
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button").textContent).toBe("Clicked 0");
    quiet.mockRestore();
  });
});
