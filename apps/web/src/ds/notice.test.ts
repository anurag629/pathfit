// P08.AC3: every error the server can send has its own readable message, so no screen is blank and
// none says "something broke" when the code says what did.
import { API_ERROR_CODES, STREAM_ERROR_KINDS, streamErrorCode } from "@pathfit/contracts/errors";
import { describe, expect, test } from "vitest";
import { SHOWN_CODES } from "../pages/states.tsx";
import { isLoadFailure } from "./boundary.tsx";
import { ERRORS, errorMessage } from "./notice.tsx";

const fallback = errorMessage("internal");

describe("error messages (P08.AC3)", () => {
  test("every API code has a message of its own", () => {
    for (const code of API_ERROR_CODES) {
      const msg = errorMessage(code);
      expect(msg.title, code).toBeTruthy();
      expect(msg.hint, code).toBeTruthy();
      if (code !== "internal") expect(msg.title, code).not.toBe(fallback.title);
    }
  });

  test("a provider failure in a chat stream reads as the provider's, not the server's", () => {
    for (const kind of STREAM_ERROR_KINDS) {
      const code = streamErrorCode(kind);
      expect(code).toBe(`provider_${kind}`);
      expect(errorMessage(code).title, kind).not.toBe(fallback.title);
    }
    expect(errorMessage("provider_network").title).not.toBe(errorMessage("network").title);
    expect(streamErrorCode("busy")).toBe("busy");
  });

  test("an unknown code still reads as something", () => {
    expect(errorMessage("nobody_knows")).toEqual(fallback);
    expect(errorMessage(undefined)).toEqual(fallback);
    expect(errorMessage("store_new_kind").title).toBe("The graph store had a problem");
  });

  test("the states page shows every code once, the design's fifteen first", () => {
    expect(new Set(SHOWN_CODES).size).toBe(SHOWN_CODES.length);
    expect([...SHOWN_CODES].sort()).toEqual(Object.keys(ERRORS).sort());
    expect(SHOWN_CODES.slice(0, 3)).toEqual(["no_key", "no_chat", "busy"]);
  });

  test("messages follow the writing rules: no dashes as punctuation, straight quotes", () => {
    for (const [code, [title, hint]] of Object.entries(ERRORS)) {
      expect(`${title} ${hint}`, code).not.toMatch(/[—–“”‘’]/);
    }
  });

  test("a part that failed to load is told apart from a bug", () => {
    expect(
      isLoadFailure(
        new TypeError("Failed to fetch dynamically imported module: /assets/canvas.js"),
      ),
    ).toBe(true);
    expect(isLoadFailure(new TypeError("Cannot read properties of undefined"))).toBe(false);
  });
});
