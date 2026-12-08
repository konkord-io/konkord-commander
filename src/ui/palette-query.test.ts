import { describe, expect, it } from "vitest";
import { isCommandQuery, isEmptyQuery } from "./palette";

describe("isCommandQuery", () => {
  it("is true while a command is being typed", () => {
    expect(isCommandQuery("/")).toBe(true);
    expect(isCommandQuery("/gh")).toBe(true);
  });

  it("is false once a space follows the command, or without a slash", () => {
    expect(isCommandQuery("/gha ")).toBe(false);
    expect(isCommandQuery("/gha porter")).toBe(false);
    expect(isCommandQuery("jira")).toBe(false);
  });
});

describe("isEmptyQuery", () => {
  it("ignores the command prefix", () => {
    expect(isEmptyQuery("")).toBe(true);
    expect(isEmptyQuery("/gha ")).toBe(true);
    expect(isEmptyQuery("/gha porter")).toBe(false);
    expect(isEmptyQuery("jira")).toBe(false);
  });
});
